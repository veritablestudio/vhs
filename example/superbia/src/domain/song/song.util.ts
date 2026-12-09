import type { Song } from "./song.schema.ts";

// The songs, until they live in a database.
const SONGS: Array<Song> = [
  { slug: "30-90", title: "30/90", lyric: "Thirty, ninety. Tick, tick." },
  { slug: "sunday", title: "Sunday", lyric: "The diner on a Sunday morning." },
  {
    slug: "boho-days",
    title: "Boho Days",
    lyric: "Rent's due, and the walls are thin.",
  },
  {
    slug: "louder-than-words",
    title: "Louder Than Words",
    lyric: "Why do we play with fire?",
  },
];

export { SONGS };
