"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LinkPreview } from "@/components/LinkPreview";
import { RELATED_KIND_LABELS, type RelatedItem } from "@/lib/research";

// Dotted, like a citation mark: it reads as "this points to my own work" and
// stays quieter than an ordinary link, so the paragraph still reads as prose.
const linkCls =
  "text-fg underline decoration-dotted decoration-fg/40 underline-offset-4 transition-colors hover:decoration-solid hover:decoration-fg";

function Card({ item }: { item: RelatedItem }) {
  // A paper's detail is its venue, which belongs with the kind label; a post's
  // or project's is a sentence, which reads better under the title.
  const isPaper = item.kind === "publication";
  const label = [RELATED_KIND_LABELS[item.kind], isPaper ? item.detail : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="space-y-1 px-3.5 py-3">
      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <p className="text-sm font-medium leading-snug text-fg text-pretty">{item.title}</p>
      {!isPaper && item.detail && (
        <p className="text-xs leading-relaxed text-muted text-pretty">{item.detail}</p>
      )}
    </div>
  );
}

/**
 * A phrase in a research write-up that cites the site's own content. Hovering
 * names what it cites, so the sentence never has to spell out a paper title.
 */
export function ResearchRef({ item, children }: { item: RelatedItem; children: ReactNode }) {
  if (!item.href) return <>{children}</>;

  const link = item.external ? (
    <a href={item.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
      {children}
    </a>
  ) : (
    <Link href={item.href} className={linkCls}>
      {children}
    </Link>
  );

  return (
    <LinkPreview url={item.href} position="bottom" inline previewContent={<Card item={item} />}>
      {link}
    </LinkPreview>
  );
}
