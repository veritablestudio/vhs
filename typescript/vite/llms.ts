import { htmlToMarkdown } from "mdream";

// What never belongs in a page's Markdown: the page's controls and what's
// hidden, and anything marked data-no-md.
const NOT_CONTENT = [
  "script",
  "style",
  "svg",
  "button",
  "form",
  "input",
  "select",
  "textarea",
  "[aria-hidden=true]",
  "[data-no-md]",
];

// Text from HTML with its entities back as characters.
type UnescapeHtmlInput = { text: string };
function unescapeHtml(input: UnescapeHtmlInput): string {
  return input.text
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

// A <meta> tag's content, by its name or property; empty if it's missing.
type MetaContentInput = {
  html: string;
  key: string;
};
function metaContent(input: MetaContentInput): string {
  const pattern = new RegExp(
    `<meta (?:name|property)="${input.key}" content="([^"]*)"`,
  );
  const found = pattern.exec(input.html);
  if (found === null || found[1] === undefined) {
    return "";
  }
  return unescapeHtml({ text: found[1] });
}

// What a page's head says about it: the page's own title (og:title, without
// the site's template), its description, and the site's name.
type PageHead = {
  title: string;
  description: string;
  siteName: string;
};
type HeadOfInput = { html: string };
function headOf(input: HeadOfInput): PageHead {
  let title = metaContent({ html: input.html, key: "og:title" });
  if (title.length === 0) {
    const found = /<title>([^<]*)<\/title>/.exec(input.html);
    if (found !== null && found[1] !== undefined) {
      title = unescapeHtml({ text: found[1] });
    }
  }
  return {
    title,
    description: metaContent({ html: input.html, key: "description" }),
    siteName: metaContent({ html: input.html, key: "og:site_name" }),
  };
}

// One page as Markdown, for AI readers: its title and description, then its
// <main>. Without a <main> there's no telling what the content is, so none.
type PageMarkdown = PageHead & { markdown: string };
type MarkdownFromHtmlInput = {
  html: string;
  origin: string;
};
function markdownFromHtml(
  input: MarkdownFromHtmlInput,
): PageMarkdown | undefined {
  if (!/<main[\s>]/.test(input.html)) {
    return undefined;
  }
  const head = headOf({ html: input.html });
  const body = htmlToMarkdown(input.html, {
    origin: input.origin, // links and images become full URLs
    isolateMain: true,
    filter: { exclude: NOT_CONTENT },
  });
  const lines = ["---"];
  if (head.title.length > 0) {
    lines.push(`title: ${JSON.stringify(head.title)}`);
  }
  if (head.description.length > 0) {
    lines.push(`description: ${JSON.stringify(head.description)}`);
  }
  lines.push("---", "", body.trim(), "");
  return { ...head, markdown: lines.join("\n") };
}

// Where a page's Markdown copy goes: /song/sunday is song/sunday.md, / is
// index.md.
type MarkdownFileInput = { path: string };
function markdownFile(input: MarkdownFileInput): string {
  let path = input.path;
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  if (path === "/") {
    return "index.md";
  }
  return `${path.slice(1)}.md`;
}

// llms.txt: the site's name and summary, then a link to every page's
// Markdown, the format AI tools look for at a site's root.
type LlmsPage = PageHead & { path: string };
type LlmsTxtInput = {
  origin: string;
  home: LlmsPage | undefined;
  pages: ReadonlyArray<LlmsPage>;
};
function llmsTxt(input: LlmsTxtInput): string {
  let name = input.origin.replace(/^https?:\/\//, "");
  let summary = "";
  if (input.home !== undefined) {
    if (input.home.siteName.length > 0) {
      name = input.home.siteName;
    } else if (input.home.title.length > 0) {
      name = input.home.title;
    }
    summary = input.home.description;
  }

  const lines = [`# ${name}`, ""];
  if (summary.length > 0) {
    lines.push(`> ${summary}`, "");
  }
  lines.push("## Pages", "");
  for (const page of input.pages) {
    const url = `${input.origin}/${markdownFile({ path: page.path })}`;
    let title = page.title;
    if (title.length === 0) {
      title = page.path;
    }
    let line = `- [${title}](${url})`;
    if (page.description.length > 0) {
      line += `: ${page.description}`;
    }
    lines.push(line);
  }
  lines.push("");
  return lines.join("\n");
}

export { llmsTxt, markdownFile, markdownFromHtml, type LlmsPage };
