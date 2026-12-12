import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { LOCAL_DATABASE_URL } from "./cloudflare.config.ts";
import { songTable } from "./src/domain/song/song.sql.ts";

// Demo songs for the dev database (`pnpm vp run seed`), never a migration.
const SONGS = [
  {
    slug: "30-90",
    title: "30/90",
    lyric: "Thirty, ninety. Tick, tick.",
    position: 1,
  },
  {
    slug: "sunday",
    title: "Sunday",
    lyric: "The diner on a Sunday morning.",
    position: 2,
  },
  {
    slug: "boho-days",
    title: "Boho Days",
    lyric: "Rent's due, and the walls are thin.",
    position: 3,
  },
  {
    slug: "louder-than-words",
    title: "Louder Than Words",
    lyric: "Why do we play with fire?",
    position: 4,
  },
];

const pool = new pg.Pool({ connectionString: LOCAL_DATABASE_URL, max: 1 });
try {
  const db = drizzle({ client: pool });
  const added = await db
    .insert(songTable)
    .values(SONGS)
    .onConflictDoNothing() // safe to run twice
    .returning({ slug: songTable.slug });
  console.log(
    `Added ${added.length} of ${SONGS.length} songs; the rest were there.`,
  );
} finally {
  await pool.end();
}
