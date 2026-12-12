// A song's slug from its title: "30/90" is "30-90", "Boho Days" is
// "boho-days". Empty when the title has no letters or digits.
type SlugFromTitleInput = { title: string };
function slugFromTitle({ title }: SlugFromTitleInput): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export { slugFromTitle };
