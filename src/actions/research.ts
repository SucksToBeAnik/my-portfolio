"use server";

import { asc, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getConfig, setConfig } from "@/actions/site-config";
import { db } from "@/db";
import { microblogs, projects, publications, researchInterests } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import {
  publicationSection,
  sortVenues,
  VENUE_STATUS_LABELS,
  venueTitle,
} from "@/lib/publications";
import {
  RESEARCH_STATEMENT_KEY,
  type RelatedItem,
  type RelatedKind,
  type ResearchInterestInput,
  refKey,
  refsInMarkdown,
  researchInterestInputSchema as schema,
} from "@/lib/research";
import { revalidateHome } from "@/lib/revalidate-home";

function revalidateResearch() {
  revalidatePath("/admin/research");
  revalidateHome();
}

export async function getResearchInterests() {
  return db.select().from(researchInterests).orderBy(asc(researchInterests.sortOrder));
}

/** Everything a research interest can point at, for the admin picker. */
export async function getRelatableContent() {
  await requireAdmin();
  const [pubs, posts, projs] = await Promise.all([
    db
      .select({ id: publications.id, title: publications.title })
      .from(publications)
      .orderBy(asc(publications.sortOrder)),
    db
      .select({ id: microblogs.id, title: microblogs.title })
      .from(microblogs)
      .where(eq(microblogs.published, true))
      .orderBy(desc(microblogs.publishedAt)),
    db
      .select({ id: projects.id, title: projects.title })
      .from(projects)
      .orderBy(asc(projects.sortOrder)),
  ]);
  return { publication: pubs, post: posts, project: projs } satisfies Record<
    RelatedKind,
    { id: number; title: string }[]
  >;
}

/**
 * Looks up the content `kind:id` references point at: a title, link and one
 * line of context each. Deleted or unpublished content resolves to nothing,
 * so its phrase renders as plain text.
 */
async function loadRefResolver() {
  const [pubs, posts, projs] = await Promise.all([
    db
      .select({
        id: publications.id,
        title: publications.title,
        url: publications.url,
        venues: publications.venues,
      })
      .from(publications),
    db
      .select({ id: microblogs.id, title: microblogs.title, microview: microblogs.microview })
      .from(microblogs)
      .where(eq(microblogs.published, true)),
    db
      .select({
        id: projects.id,
        title: projects.title,
        url: projects.url,
        microview: projects.microview,
        published: projects.published,
      })
      .from(projects),
  ]);

  const resolve: Record<RelatedKind, (id: number) => RelatedItem | null> = {
    publication: (id) => {
      const p = pubs.find((x) => x.id === id);
      if (!p) return null;
      const venues = p.venues ?? [];
      const venue = sortVenues(venues)[0];
      const name = venue ? venueTitle(venue) : "";
      const section = publicationSection(venues);
      return {
        kind: "publication",
        title: p.title,
        href: p.url,
        external: true,
        // Published work and preprints ("arXiv 2025") go by the venue alone;
        // anything pending says so, so a submission never reads as an acceptance.
        detail:
          section === "published" || section === "preprint"
            ? name || null
            : [VENUE_STATUS_LABELS[section], name].filter(Boolean).join(" · "),
      };
    },
    post: (id) => {
      const p = posts.find((x) => x.id === id);
      return p
        ? {
            kind: "post",
            title: p.title,
            href: `/posts/${p.id}`,
            external: false,
            detail: p.microview,
          }
        : null;
    },
    project: (id) => {
      const p = projs.find((x) => x.id === id);
      if (!p) return null;
      // Same rule as SelectedProjects: deep-dive page if published, else the live site.
      return p.published
        ? {
            kind: "project",
            title: p.title,
            href: `/projects/${p.id}`,
            external: false,
            detail: p.microview,
          }
        : { kind: "project", title: p.title, href: p.url, external: true, detail: p.microview };
    },
  };

  return (markdown: string) => {
    const refs: Record<string, RelatedItem> = {};
    for (const ref of refsInMarkdown(markdown)) {
      const item = resolve[ref.kind](ref.id);
      if (item) refs[refKey(ref)] = item;
    }
    return refs;
  };
}

/** The home page's research statement, with the content it cites resolved. */
export async function getResearchStatement() {
  const [markdown, resolveRefs] = await Promise.all([
    getConfig(RESEARCH_STATEMENT_KEY),
    loadRefResolver(),
  ]);
  const text = markdown?.trim() ?? "";
  return { markdown: text, refs: resolveRefs(text) };
}

export async function saveResearchStatement(markdown: string) {
  await requireAdmin();
  // setConfig revalidates the home page.
  await setConfig(RESEARCH_STATEMENT_KEY, z.string().trim().max(4000).parse(markdown));
  revalidatePath("/admin/research");
}

/** Research interests with their cited content resolved, as context for the Ask chat. */
export async function getResearchForChat() {
  const [interests, resolveRefs] = await Promise.all([getResearchInterests(), loadRefResolver()]);
  return interests.map((r) => ({
    id: r.id,
    title: r.title,
    question: r.question,
    keywords: r.keywords ?? [],
    summary: r.summary,
    refs: resolveRefs(r.summary),
  }));
}

// `related` mirrors the write-up's inline references, so it can't drift from
// what the page actually cites.
const withRelated = (parsed: ReturnType<typeof schema.parse>) => ({
  ...parsed,
  related: refsInMarkdown(parsed.summary),
});

export async function createResearchInterest(data: ResearchInterestInput) {
  await requireAdmin();
  const parsed = schema.parse(data);
  const maxOrder = await db
    .select({ max: sql<number>`max(${researchInterests.sortOrder})` })
    .from(researchInterests)
    .then((r) => r[0]?.max ?? -1);
  await db.insert(researchInterests).values({ ...withRelated(parsed), sortOrder: maxOrder + 1 });
  revalidateResearch();
}

export async function updateResearchInterest(id: number, data: ResearchInterestInput) {
  await requireAdmin();
  const parsed = schema.parse(data);
  await db
    .update(researchInterests)
    .set({ ...withRelated(parsed), updatedAt: new Date() })
    .where(eq(researchInterests.id, id));
  revalidateResearch();
}

export async function deleteResearchInterest(id: number) {
  await requireAdmin();
  await db.delete(researchInterests).where(eq(researchInterests.id, id));
  revalidateResearch();
}

export async function reorderResearchInterests(items: { id: number; sortOrder: number }[]) {
  await requireAdmin();
  await Promise.all(
    items.map(({ id, sortOrder }) =>
      db.update(researchInterests).set({ sortOrder }).where(eq(researchInterests.id, id)),
    ),
  );
  revalidateResearch();
}
