import { CONTEXT_CHANNEL } from "../client/realtime.ts";

// The two Durable Objects behind realtime, as the API Worker exports them
// (cloudflare.config.ts declares both). Reached through ctx.exports, so no
// bindings: VhsChannel per channel, VhsPerson per person.
const CHANNEL_EXPORT = "VhsChannel";
const PERSON_EXPORT = "VhsPerson";

// What the objects are called with: a note's id, a listening person, a
// poked channel, and an object's name ("song", "user:jon").
type NoteInput = { id: string };
type AddListenerInput = { person: string };
type PokeInput = { channel: string };
type ObjectNameInput = { name: string };

// A channel's object: a router. It knows who listens and which notes are
// still on their way.
type ChannelObject = {
  expect: (input: NoteInput) => Promise<void>; // armed before commit
  deliver: (input: NoteInput) => Promise<void>; // after commit
  addListener: (input: AddListenerInput) => Promise<void>;
};

// A person's object: their open apps' sockets.
type PersonObject = {
  fetch: (request: Request) => Promise<Response>; // the socket's upgrade
  poke: (input: PokeInput) => Promise<boolean>; // anyone listening
};

// Both objects by name: a channel's name, or a person's.
type RealtimeObjects = {
  channel: (input: ObjectNameInput) => ChannelObject;
  person: (input: ObjectNameInput) => PersonObject;
};

// What ctx.exports holds for a Durable Object class.
type Namespace = { getByName: (name: string) => unknown };

// Whether an export is a Durable Object namespace. Read, not checked with
// "in": workerd's exports are callable stubs that don't answer "in".
type IsNamespaceInput = { value: unknown };
function isNamespace(input: IsNamespaceInput): boolean {
  if (input.value === null || input.value === undefined) {
    return false;
  }
  const namespace = input.value as { getByName?: unknown };
  return typeof namespace.getByName === "function";
}

// The realtime objects from a Worker's or object's ctx.exports, or
// undefined when the app doesn't export them (a test without workerd).
type RealtimeObjectsFromExportsInput = { exports: unknown };
function realtimeObjectsFromExports(
  input: RealtimeObjectsFromExportsInput,
): RealtimeObjects | undefined {
  if (input.exports === null || input.exports === undefined) {
    return undefined;
  }
  const exports = input.exports as Record<string, unknown>;
  const channels = exports[CHANNEL_EXPORT];
  const people = exports[PERSON_EXPORT];
  if (!isNamespace({ value: channels }) || !isNamespace({ value: people })) {
    return undefined;
  }
  return {
    channel: (objectName: ObjectNameInput): ChannelObject => {
      return (channels as Namespace).getByName(
        objectName.name,
      ) as ChannelObject;
    },
    person: (objectName: ObjectNameInput): PersonObject => {
      return (people as Namespace).getByName(objectName.name) as PersonObject;
    },
  };
}

// A signed-in person's object is named after their user id.
const USER_PREFIX = "user:";
const GUEST_PREFIX = "guest:";

// The user id in an app's context, by VHS's one rule: context.user.id.
// Null for a guest.
type UserIdFromContextInput = { context: unknown };
function userIdFromContext(input: UserIdFromContextInput): string | null {
  if (typeof input.context !== "object" || input.context === null) {
    return null;
  }
  if (!("user" in input.context)) {
    return null;
  }
  const user = input.context.user;
  if (typeof user !== "object" || user === null || !("id" in user)) {
    return null;
  }
  if (typeof user.id !== "string") {
    return null;
  }
  return user.id;
}

// The person object for a context: user:<id>, or a new guest:<random>,
// one per connection, since guests share nothing.
type PersonNameFromContextInput = { context: unknown };
function personNameFromContext(input: PersonNameFromContextInput): string {
  const userId = userIdFromContext({ context: input.context });
  if (userId === null) {
    return `${GUEST_PREFIX}${crypto.randomUUID()}`;
  }
  return `${USER_PREFIX}${userId}`;
}

// The user id a person object is named after, or null for a guest.
type UserIdFromPersonInput = { person: string };
function userIdFromPerson(input: UserIdFromPersonInput): string | null {
  if (!input.person.startsWith(USER_PREFIX)) {
    return null;
  }
  return input.person.slice(USER_PREFIX.length);
}

// Where a person's "context" really goes: their own channel underneath,
// context/<user id>. Guests have none.
type ContextChannelForUserInput = { userId: string | null };
function contextChannelForUser(
  input: ContextChannelForUserInput,
): string | undefined {
  if (input.userId === null) {
    return undefined;
  }
  return `${CONTEXT_CHANNEL}/${input.userId}`;
}

export {
  type AddListenerInput,
  type NoteInput,
  type ObjectNameInput,
  type PokeInput,
  contextChannelForUser,
  personNameFromContext,
  realtimeObjectsFromExports,
  userIdFromContext,
  userIdFromPerson,
  type ChannelObject,
  type PersonObject,
  type RealtimeObjects,
};
