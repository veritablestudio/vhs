import { boolean, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Better Auth's tables, written out: the core four, plus the admin plugin's
// columns on user and session. Better Auth writes them; the app reads them.
// A new plugin's tables or columns go here too, then a migration.

// Everyone who has signed in, one row each.
const userTable = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(), // "" until they set one: email codes don't ask
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false), // true once a code worked
  image: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  role: text(), // admin plugin: "admin", or "user" by default
  banned: boolean().default(false), // admin plugin
  banReason: text(),
  banExpires: timestamp({ withTimezone: true }),
});

// One signed-in device each: its cookie or bearer token is `token`.
const sessionTable = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(
        (): typeof userTable.id => {
          return userTable.id;
        },
        { onDelete: "cascade" },
      ),
    impersonatedBy: text(), // admin plugin: the admin acting as this user
  },
  (table) => {
    return [index("session_user_id_index").on(table.userId)];
  },
);

// How each user signs in. Email codes need none; other sign-in methods,
// like Apple or Google, add a row per user.
const accountTable = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(
        (): typeof userTable.id => {
          return userTable.id;
        },
        { onDelete: "cascade" },
      ),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => {
    return [index("account_user_id_index").on(table.userId)];
  },
);

// Codes waiting to be used: each email code, until it works or expires.
const verificationTable = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(), // which email the code is for
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [index("verification_identifier_index").on(table.identifier)];
  },
);

export { accountTable, sessionTable, userTable, verificationTable };
