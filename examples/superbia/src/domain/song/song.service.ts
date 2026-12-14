import { failure, success, type Result } from "@veritable/vhs";
import { asc, eq, sql } from "drizzle-orm";
import type { ServiceInput } from "../../app/context.ts";
import type { Song, SongCreateInput, SongListInput } from "./song.schema.ts";
import { songTable } from "./song.sql.ts";
import { slugFromTitle } from "./song.util.ts";

// The columns a Song is made of: everything but its setlist position.
const SONG_COLUMNS = {
  slug: songTable.slug,
  title: songTable.title,
  lyric: songTable.lyric,
};

// Every song, in setlist order.
async function list({
  resources,
}: ServiceInput<SongListInput>): Promise<Result<Array<Song>>> {
  const songs = await resources.db
    .select(SONG_COLUMNS)
    .from(songTable)
    .orderBy(asc(songTable.position));
  return success({ value: songs });
}

// One song by its slug, or notFound.
type SongReadInput = { slug: string };
async function read({
  resources,
  input,
}: ServiceInput<SongReadInput>): Promise<Result<Song>> {
  const found = await resources.db
    .select(SONG_COLUMNS)
    .from(songTable)
    .where(eq(songTable.slug, input.slug));
  const first = found[0];
  if (first === undefined) {
    return failure({ category: "notFound", code: "songNotFound" });
  }
  return success({ value: first });
}

// A new song at the end of the setlist, or conflict when its slug is taken.
async function create({
  resources,
  input,
}: ServiceInput<SongCreateInput>): Promise<Result<Song>> {
  const slug = slugFromTitle({ title: input.title });
  if (slug.length === 0) {
    return failure({
      category: "badRequest",
      code: "titleHasNoLetters",
      message: "A title needs a letter or a digit.",
    });
  }
  return await resources.db.transaction(
    async (transaction): Promise<Result<Song>> => {
      const added = await transaction
        .insert(songTable)
        .values({
          slug,
          title: input.title,
          lyric: input.lyric,
          position: sql`(SELECT coalesce(max(${songTable.position}), 0) + 1 FROM ${songTable})`,
        })
        .onConflictDoNothing()
        .returning(SONG_COLUMNS);
      const first = added[0];
      if (first === undefined) {
        return failure({ category: "conflict", code: "songExists" });
      }
      await resources.channels.publish({ channel: "song", transaction }); // commits with the song
      return success({ value: first });
    },
  );
}

// The song domain's logic; routes and other services call it.
const song = { list, read, create };

export { song };
