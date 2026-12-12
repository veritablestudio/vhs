import { z } from "zod";

// A song as the API sends it.
const Song = z.object({
  slug: z.string(),
  title: z.string(),
  lyric: z.string(),
});
type Song = z.infer<typeof Song>;

// What listing songs takes: nothing yet. Filters and paging go here.
const SongListInput = z.object({});
type SongListInput = z.infer<typeof SongListInput>;

// What adding a song takes: its title and a lyric. The slug comes from the
// title, and it goes to the end of the setlist.
const SongCreateInput = z.object({
  title: z.string().trim().min(1).max(100),
  lyric: z.string().trim().max(500),
});
type SongCreateInput = z.infer<typeof SongCreateInput>;

export { Song, SongCreateInput, SongListInput };
