// The songs the site lists. Each one gets a prerendered page.
type Song = {
  slug: string;
  title: string;
  lyric: string;
};

const songs: Array<Song> = [
  { slug: "30-90", title: "30/90", lyric: "**Thirty**, ninety. Tick, tick." },
  {
    slug: "sunday",
    title: "Sunday",
    lyric: "The *diner* on a Sunday morning.",
  },
  {
    slug: "boho-days",
    title: "Boho Days",
    lyric: "Rent's due, and the walls are thin.",
  },
];

export { songs, type Song };
