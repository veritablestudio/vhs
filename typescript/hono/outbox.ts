import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { NodePgTransaction } from "drizzle-orm/node-postgres";
import type { EmptyRelations } from "drizzle-orm/relations";
import { index, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Database } from "./database.ts";

// VHS's own tables live in the vhs schema, beside the app's in public.
const vhsSchema = pgSchema("vhs");

// One note per changed channel, written in the same transaction as the
// write, so the data and the note commit together. No data, no recipients.
const outboxTable = vhsSchema.table(
  "outbox",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`), // Postgres 18
    channel: text("channel").notNull(), // "song/30-90"
    userId: text("user_id"), // whose authority, null for a guest
    actorId: text("actor_id"), // the agent doing it, null for a person
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => {
    return [
      index("outbox_channel_created_at").on(table.channel, table.createdAt),
    ];
  },
);

// How long notes are kept, so agents can catch up by id.
const KEEP_NOTES = sql`interval '1 day'`;

// The database itself, or the write's own transaction.
type Writer = Database | NodePgTransaction<EmptyRelations>;

// Saves one note and gives back its id; also lets go of this channel's
// notes older than a day.
type SaveNoteInput = {
  writer: Writer;
  channel: string;
  userId: string | null;
};
async function saveNote(input: SaveNoteInput): Promise<string> {
  await input.writer
    .delete(outboxTable)
    .where(
      and(
        eq(outboxTable.channel, input.channel),
        lt(outboxTable.createdAt, sql`now() - ${KEEP_NOTES}`),
      ),
    );
  const saved = await input.writer
    .insert(outboxTable)
    .values({ channel: input.channel, userId: input.userId })
    .returning({ id: outboxTable.id });
  const first = saved[0];
  if (first === undefined) {
    throw new Error("Postgres saved the note but gave back no id.");
  }
  return first.id;
}

// Which of these notes were committed: the rest were rolled back, or their
// transaction is still open.
type CommittedNotesInput = {
  db: Database;
  ids: Array<string>;
};
async function committedNotes(
  input: CommittedNotesInput,
): Promise<Array<string>> {
  if (input.ids.length === 0) {
    return [];
  }
  const found = await input.db
    .select({ id: outboxTable.id })
    .from(outboxTable)
    .where(inArray(outboxTable.id, input.ids));
  return found.map((row: { id: string }): string => {
    return row.id;
  });
}

export { committedNotes, outboxTable, saveNote, vhsSchema, type Writer };
