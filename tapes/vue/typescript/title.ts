// The title in the template ("Sunday · Superbia"), or the site name alone.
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
