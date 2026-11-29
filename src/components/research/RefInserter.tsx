"use client";

import type { RefObject } from "react";
import { RELATED_KINDS, type RelatedKind, refKey, refsInMarkdown } from "@/lib/research";

const GROUP_LABELS: Record<RelatedKind, string> = {
  publication: "Papers",
  post: "Posts",
  project: "Projects",
};

/**
 * Links a phrase in the write-up to the site's own content: select the words,
 * then pick what they cite. With nothing selected, the item's title is
 * inserted at the cursor. Items the write-up already cites are marked.
 */
export function RefInserter({
  options,
  textareaRef,
  value,
  onChange,
}: {
  options: Record<RelatedKind, { id: number; title: string }[]>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
}) {
  const cited = new Set(refsInMarkdown(value).map(refKey));

  function insert(kind: RelatedKind, id: number, title: string) {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const text = value.slice(start, end).trim() || title;
    const link = `[${text}](${kind}:${id})`;
    onChange(value.slice(0, start) + link + value.slice(end));
    // Put the cursor after the new link once React has re-rendered the value.
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + link.length, start + link.length);
    });
  }

  return (
    <div className="space-y-3">
      {RELATED_KINDS.map((kind) =>
        options[kind].length === 0 ? null : (
          <div key={kind} className="space-y-1">
            <p className="text-[11px] text-fg/40">{GROUP_LABELS[kind]}</p>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-hairline">
              {options[kind].map((item) => {
                const isCited = cited.has(refKey({ kind, id: item.id }));
                return (
                  <button
                    key={item.id}
                    type="button"
                    // Keep the textarea's selection: a mousedown on the button
                    // would otherwise blur it first.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(kind, item.id, item.title)}
                    className="flex w-full items-center gap-2 border-b border-hairline px-3 py-1.5 text-left text-xs last:border-b-0 hover:bg-hover-bg"
                  >
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {isCited && (
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-fg/40">
                        cited
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ),
      )}
    </div>
  );
}
