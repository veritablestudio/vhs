import { failure, success, type Result } from "@veritable/vhs/result";
import type { Song } from "./song.schema.ts";
import { SONGS } from "./song.util.ts";

// Every song, in setlist order.
function list(): Result<Array<Song>> {
  return success({ value: SONGS });
}

// One song by its slug, or notFound.
type GetInput = { slug: string };
function get(input: GetInput): Result<Song> {
  const found = SONGS.find((each: Song): boolean => {
    return each.slug === input.slug;
  });
  if (found === undefined) {
    return failure({ category: "notFound", code: "songNotFound" });
  }
  return success({ value: found });
}

// The song domain's logic; routes and other services call it.
const song = { list, get };

export { song };
