import { z } from "zod";

// A research interest links back to existing content rather than copying it,
// so a renamed post or paper shows its current title here too.

export const RELATED_KINDS = ["publication", "post", "project"] as const;
export type RelatedKind = (typeof RELATED_KINDS)[number];

export const relatedRefSchema = z.object({
  kind: z.enum(RELATED_KINDS),
  id: z.number().int(),
});
export type RelatedRef = z.infer<typeof relatedRefSchema>;

// The research statement shown on the academia home page: one Markdown
// paragraph in site_config, citing content with `kind:id` links.
export const RESEARCH_STATEMENT_KEY = "research_statement";

export const researchInterestInputSchema = z.object({
  title: z.string().trim().min(1),
  question: z.string().trim().default(""),
  keywords: z.array(z.string().trim().min(1)).max(6).default([]),
  summary: z.string().trim().default(""),
});
export type ResearchInterestInput = z.input<typeof researchInterestInputSchema>;

export interface RelatedItem {
  kind: RelatedKind;
  title: string;
  href: string | null;
  external: boolean;
  /** One line of context for the hover card: a paper's venue, a project's pitch. */
  detail: string | null;
}

// ---- Inline references -------------------------------------------------------

// A write-up cites the site's own content with Markdown links whose target is
// `kind:id`, e.g. `[Bengali memes](publication:2)`. They resolve at render time,
// so a renamed paper keeps working and a deleted one degrades to plain text.

const REF_HREF = new RegExp(`^(${RELATED_KINDS.join("|")}):(\\d+)$`);
const REF_LINK = new RegExp(`\\]\\((${RELATED_KINDS.join("|")}):(\\d+)\\)`, "g");

export const refKey = (ref: RelatedRef) => `${ref.kind}:${ref.id}`;

/** The reference a link target points at, or null for an ordinary URL. */
export function parseRefHref(href: string | undefined): RelatedRef | null {
  const m = href?.match(REF_HREF);
  return m ? { kind: m[1] as RelatedKind, id: Number(m[2]) } : null;
}

/** Every distinct reference cited in a write-up, in reading order. */
export function refsInMarkdown(markdown: string): RelatedRef[] {
  const seen = new Map<string, RelatedRef>();
  for (const m of markdown.matchAll(REF_LINK)) {
    const ref = { kind: m[1] as RelatedKind, id: Number(m[2]) };
    seen.set(refKey(ref), ref);
  }
  return [...seen.values()];
}

/** Rewrites reference links to their real URLs (or bare text), for plain-text consumers. */
export function resolveRefLinks(markdown: string, items: Record<string, RelatedItem>): string {
  return markdown.replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (whole, text: string, href: string) => {
    const ref = parseRefHref(href);
    if (!ref) return whole;
    const item = items[refKey(ref)];
    return item?.href ? `[${text}](${item.href})` : text;
  });
}

export const RELATED_KIND_LABELS: Record<RelatedKind, string> = {
  publication: "paper",
  post: "post",
  project: "project",
};
