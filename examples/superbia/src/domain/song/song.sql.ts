import { integer, pgTable, text } from "drizzle-orm/pg-core";

// The songs, one row each.
const songTable = pgTable("song", {
  slug: text().primaryKey(), // "30-90": the song's address
  title: text().notNull(),
  lyric: text().notNull(),
  position: integer().notNull(), // its place in the setlist, from 1
});

export { songTable };
