import { PublicationEntry, type PublicationView } from "@/components/publications/PublicationEntry";
import { VenueLegend } from "@/components/publications/VenueLegend";
import { SectionHeader } from "@/components/SectionHeader";
import {
  PUBLICATION_SECTION_LABELS,
  PUBLICATION_SECTIONS,
  type PublicationLink,
  type PublicationSection,
  parseAuthors,
  publicationSection,
  publicationYear,
  type Venue,
} from "@/lib/publications";

interface PublicationRow {
  id: number;
  title: string;
  url: string | null;
  authors: string | null;
  venues: Venue[] | null;
  links: PublicationLink[] | null;
  bibtex: string | null;
  description: string | null;
  publishedOn: string | null;
}

const FOOTNOTES: Record<string, string> = {
  "*": "equal contribution",
  "†": "corresponding author",
};

export function HomePublications({ publications }: { publications: PublicationRow[] }) {
  if (publications.length === 0) return null;

  const views: (PublicationView & { year: string; section: PublicationSection })[] =
    publications.map((p) => {
      const venues = p.venues ?? [];
      const section = publicationSection(venues);
      return {
        ...p,
        authors: parseAuthors(p.authors),
        venues,
        links: p.links ?? [],
        section,
        // A target venue's year is a plan, not a date the work came out.
        year:
          section === "in_preparation"
            ? (p.publishedOn?.slice(0, 4) ?? "")
            : publicationYear({ publishedOn: p.publishedOn, venues }),
      };
    });

  // Strongest standing first, each section in the order set from the admin.
  const groups = PUBLICATION_SECTIONS.map((section) => ({
    section,
    items: views.filter((v) => v.section === section),
  })).filter((g) => g.items.length > 0);
  // A lone "Published" group needs no heading; anything else must say where it stands.
  const labelled = groups.length > 1 || groups[0]?.section !== "published";

  const types = new Set(views.flatMap((v) => v.venues.map((venue) => venue.type)));
  const marks = new Set(views.flatMap((v) => v.authors.flatMap((a) => [...a.marks])));
  const footnotes = Object.entries(FOOTNOTES).filter(([mark]) => marks.has(mark));

  return (
    <section>
      <SectionHeader
        label="Publications"
        bordered
        aside={types.size > 1 && <VenueLegend types={types} />}
      />
      <div className="space-y-10 pt-2">
        {groups.map(({ section, items }) => (
          <div key={section} className="space-y-4">
            {labelled && (
              <h3 className="flex items-baseline gap-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                {PUBLICATION_SECTION_LABELS[section]}
                <span className="tabular-nums text-muted/60">{items.length}</span>
              </h3>
            )}
            <div className="space-y-7">
              {items.map((pub) => (
                <PublicationEntry key={pub.id} pub={pub} year={pub.year} section={section} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {footnotes.length > 0 && (
        <p className="pt-6 text-[11px] text-muted">
          {footnotes.map(([mark, label]) => (
            <span key={mark} className="mr-3">
              <sup>{mark}</sup> {label}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}
