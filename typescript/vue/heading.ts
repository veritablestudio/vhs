// One ## heading of a .md page: its text, and the id a link to it uses
// ("#the-band"). VHS's build lists a page's headings on its route's meta.
// Its own file, with no imports, so the build can use it without pulling in
// the browser code beside MarkdownPage.
type MarkdownHeading = { id: string; text: string };

export type { MarkdownHeading };
