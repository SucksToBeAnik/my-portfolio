import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import { ResearchRef } from "@/components/research/ResearchRef";
import { SectionHeader } from "@/components/SectionHeader";
import { parseRefHref, type RelatedItem, refKey } from "@/lib/research";

type Components = React.ComponentProps<typeof ReactMarkdown>["components"];

// `kind:id` targets would otherwise be stripped as an unknown URL scheme.
const urlTransform = (url: string) => (parseRefHref(url) ? url : defaultUrlTransform(url));

function components(refs: Record<string, RelatedItem>): Components {
  return {
    p: ({ children }) => <p>{children}</p>,
    a: ({ href, children }) => {
      const ref = parseRefHref(href);
      if (ref) {
        const item = refs[refKey(ref)];
        // Cited content that's gone (deleted, unpublished) leaves plain text.
        return item ? <ResearchRef item={item}>{children}</ResearchRef> : children;
      }
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-fg underline decoration-fg/30 underline-offset-4 hover:decoration-fg"
        >
          {children}
        </a>
      );
    },
  };
}

/**
 * The research statement: a short paragraph a visitor can read in one pass,
 * with the work behind each claim linked inline rather than listed below.
 */
export function ResearchSection({
  markdown,
  refs,
}: {
  markdown: string;
  /** Content the statement cites, keyed `kind:id`. */
  refs: Record<string, RelatedItem>;
}) {
  if (!markdown) return null;

  return (
    <section>
      <SectionHeader label="Research Interests" bordered />
      <div className="space-y-4 text-[15px] leading-7 text-fg/80">
        <ReactMarkdown
          allowedElements={["p", "a", "strong", "em"]}
          unwrapDisallowed
          urlTransform={urlTransform}
          components={components(refs)}
        >
          {markdown}
        </ReactMarkdown>
      </div>
    </section>
  );
}
