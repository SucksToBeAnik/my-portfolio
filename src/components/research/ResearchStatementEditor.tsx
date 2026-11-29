"use client";

import { ArrowUpRight, LinkBreak, Quotes, TextB, TextItalic } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import LinkExtension from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Markdown } from "tiptap-markdown";
import { saveResearchStatement } from "@/actions/research";
import {
  parseRefHref,
  RELATED_KIND_LABELS,
  RELATED_KINDS,
  type RelatedKind,
  refKey,
  refsInMarkdown,
} from "@/lib/research";

type Options = Record<RelatedKind, { id: number; title: string }[]>;

// Past this, the paragraph stops being a quick read.
const WORD_BUDGET = 100;

const getMarkdown = (editor: Editor) =>
  (editor.storage as unknown as { markdown: { getMarkdown: () => string } }).markdown
    .getMarkdown()
    .trim();

const countWords = (text: string) => text.split(/\s+/).filter((w) => /\w/.test(w)).length;

function MenuBtn({
  active,
  onClick,
  label,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors ${
        active ? "bg-nav-active-bg text-nav-active-text" : "text-fg/70 hover:bg-hover-bg"
      }`}
    >
      {children}
    </button>
  );
}

/** Search-as-you-type list of the site's papers, posts and projects. */
function CitePicker({ options, onPick }: { options: Options; onPick: (href: string) => void }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const groups = RELATED_KINDS.map((kind) => ({
    kind,
    items: options[kind].filter((o) => o.title.toLowerCase().includes(needle)),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="w-80 space-y-2 p-2">
      <input
        // biome-ignore lint/a11y/noAutofocus: the picker opens because the admin asked to search it.
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          const first = groups[0]?.items[0];
          if (e.key === "Enter" && first) {
            e.preventDefault();
            onPick(`${groups[0].kind}:${first.id}`);
          }
        }}
        placeholder="Cite a paper, post or project…"
        className="w-full rounded-md border border-hairline bg-hover-bg px-2.5 py-1.5 text-xs text-fg placeholder-fg/30 focus:border-fg/30 focus:outline-none"
      />
      <div className="max-h-64 space-y-2 overflow-y-auto">
        {groups.map(({ kind, items }) => (
          <div key={kind}>
            <p className="px-1.5 pb-0.5 font-mono text-[10px] uppercase tracking-wider text-fg/40">
              {RELATED_KIND_LABELS[kind]}s
            </p>
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onPick(`${kind}:${item.id}`)}
                className="block w-full truncate rounded px-1.5 py-1 text-left text-xs text-fg/80 hover:bg-hover-bg hover:text-fg"
              >
                {item.title}
              </button>
            ))}
          </div>
        ))}
        {groups.length === 0 && <p className="px-1.5 py-1 text-xs text-fg/40">No matches</p>}
      </div>
    </div>
  );
}

function SelectionMenu({ editor, options }: { editor: Editor; options: Options | undefined }) {
  const [citing, setCiting] = useState(false);
  const s = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      link: editor.isActive("link"),
    }),
  });

  // A new selection starts on the formatting row, not a stale search.
  useEffect(() => {
    const reset = () => setCiting(false);
    editor.on("selectionUpdate", reset);
    return () => {
      editor.off("selectionUpdate", reset);
    };
  }, [editor]);

  if (citing && options) {
    return (
      <CitePicker
        options={options}
        onPick={(href) => {
          editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
          setCiting(false);
        }}
      />
    );
  }

  return (
    <div className="flex items-center gap-0.5 p-1">
      <MenuBtn
        label="Bold"
        active={s.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <TextB weight="bold" className="h-3.5 w-3.5" />
      </MenuBtn>
      <MenuBtn
        label="Italic"
        active={s.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <TextItalic className="h-3.5 w-3.5" />
      </MenuBtn>
      <span className="mx-0.5 h-4 w-px bg-hairline" />
      <MenuBtn label="Cite your work" active={s.link} onClick={() => setCiting(true)}>
        <Quotes className="h-3.5 w-3.5" />
        {s.link ? "Change citation" : "Cite"}
      </MenuBtn>
      {s.link && (
        <MenuBtn
          label="Remove link"
          onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}
        >
          <LinkBreak className="h-3.5 w-3.5" />
        </MenuBtn>
      )}
    </div>
  );
}

/**
 * Edits the research statement in place, in the same type the home page sets
 * it in, so what you write is what visitors read. Select a phrase to bold it
 * or cite your own work; citations show as the same dotted underline.
 */
export function ResearchStatementEditor({
  initial,
  options,
}: {
  initial: string;
  options: Options | undefined;
}) {
  const [markdown, setMarkdown] = useState(initial.trim());
  const [saved, setSaved] = useState(initial.trim());
  const dirty = markdown !== saved;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        // A statement is a few plain paragraphs: no headings, lists or code.
        heading: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        blockquote: false,
        codeBlock: false,
        code: false,
        horizontalRule: false,
        strike: false,
        link: false,
      }),
      LinkExtension.configure({
        openOnClick: false,
        autolink: false,
        // `kind:id` citations aren't URLs the default validator knows.
        isAllowedUri: (url, ctx) => Boolean(parseRefHref(url)) || ctx.defaultValidate(url),
      }),
      Placeholder.configure({ placeholder: "I am interested in…" }),
      Markdown.configure({ html: false, transformPastedText: true }),
    ],
    content: initial,
    editorProps: {
      attributes: {
        class:
          "min-h-40 text-[15px] leading-7 text-fg/80 focus:outline-none [&_p+p]:mt-4 [&_strong]:text-fg [&_a]:text-fg [&_a]:underline [&_a]:decoration-dotted! [&_a]:decoration-fg/40! [&_a]:underline-offset-4!",
      },
    },
    onUpdate: ({ editor }) => setMarkdown(getMarkdown(editor)),
  });

  const save = useMutation({
    mutationFn: (value: string) => saveResearchStatement(value),
    onSuccess: (_r, value) => {
      setSaved(value);
      toast.success("Statement saved");
    },
    onError: () => toast.error("Failed to save"),
  });

  // ⌘S / Ctrl+S saves without reaching for the button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (dirty && !save.isPending) save.mutate(markdown);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, markdown, save]);

  const words = countWords(editor?.getText() ?? markdown);
  const cited = refsInMarkdown(markdown).map((ref) => ({
    key: refKey(ref),
    kind: ref.kind,
    title: options?.[ref.kind].find((o) => o.id === ref.id)?.title ?? "Missing item",
  }));

  return (
    <section className="overflow-hidden rounded-2xl border border-hairline">
      <div className="flex items-center justify-between gap-4 border-b border-hairline px-5 py-3">
        <div>
          <h2 className="text-sm font-medium">Research statement</h2>
          <p className="text-[11px] text-fg/40">
            What visitors read on the academia home page. Select a phrase to bold it or cite your
            work.
          </p>
        </div>
        <a
          href="/?for=academia"
          target="_blank"
          rel="noopener noreferrer"
          className="flex shrink-0 items-center gap-1 text-[11px] text-fg/50 hover:text-fg"
        >
          View on site
          <ArrowUpRight className="h-3 w-3" />
        </a>
      </div>

      {/* Same measure as the home page column, so line breaks match too. */}
      <div className="px-5 py-6">
        <div className="mx-auto max-w-[680px]">
          <EditorContent editor={editor} />
        </div>
      </div>

      {editor && (
        <BubbleMenu
          editor={editor}
          options={{ placement: "top" }}
          shouldShow={({ state }) => !state.selection.empty}
          className="rounded-lg border border-hairline bg-bg shadow-xl"
        >
          <SelectionMenu editor={editor} options={options} />
        </BubbleMenu>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-5 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-fg/50">
          {cited.length > 0 ? (
            <>
              <span className="text-fg/40">Cites</span>
              {cited.map((c) => (
                <span
                  key={c.key}
                  className="max-w-56 truncate rounded-full border border-hairline px-2 py-0.5"
                  title={`${RELATED_KIND_LABELS[c.kind]}: ${c.title}`}
                >
                  {c.title}
                </span>
              ))}
            </>
          ) : (
            <span className="text-fg/40">No citations yet</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span
            className={`font-mono text-[11px] tabular-nums ${words > WORD_BUDGET ? "text-fg" : "text-fg/40"}`}
          >
            {words} / ~{WORD_BUDGET} words
          </span>
          <button
            type="button"
            onClick={() => save.mutate(markdown)}
            disabled={!dirty || save.isPending}
            className="rounded-lg bg-fg px-3 py-1.5 text-xs font-medium text-bg transition-all hover:opacity-90 disabled:opacity-40"
          >
            {save.isPending ? "Saving…" : dirty ? "Save" : "Saved"}
          </button>
        </div>
      </div>
    </section>
  );
}
