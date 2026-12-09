import { success, type Result } from "@veritable/vhs/result";
import type { Song } from "./song.schema.ts";

// The songs, until they live in a database.
const SONGS: Array<Song> = [
  { slug: "30-90", title: "30/90" },
  { slug: "sunday", title: "Sunday" },
  { slug: "boho-days", title: "Boho Days" },
  { slug: "louder-than-words", title: "Louder Than Words" },
];

// Every song, in setlist order.
function list(): Result<Array<Song>> {
  return success({ value: SONGS });
}

// The song domain's logic; routes and other services call it.
const song = { list };

export { song };
