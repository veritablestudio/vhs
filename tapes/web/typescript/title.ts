// The page's title in the site's template ("Sunday · Superbia"). A page
// without a title shows just the site name, never a stray " · Superbia".
type TitleFromTemplateInput = {
  title: string | undefined;
  template: string;
  siteName: string | undefined;
};
function titleFromTemplate(input: TitleFromTemplateInput): string | null {
  if (input.title === undefined || input.title.length === 0) {
    return input.siteName ?? null;
  }
  return input.template.replaceAll("%s", input.title);
}

export { titleFromTemplate };
