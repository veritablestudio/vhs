// @veritable/vhs/hono/realtime: the two Durable Objects behind the socket.
// The API Worker exports both: export { VhsChannel, VhsPerson } from here.
// workerd's types, for VHS's own typecheck; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./cloudflare.d.ts" />
import { DurableObject } from "cloudflare:workers";
import {
  channelsFromText,
  CONTEXT_CHANNEL,
  isChannel,
  PING,
  PONG,
  type PokedMessage,
} from "../client/realtime.ts";
import { databaseForRequest } from "./database.ts";
import {
  contextChannelForUser,
  realtimeObjectsFromExports,
  userIdFromPerson,
  type AddListenerInput,
  type NoteInput,
  type RealtimeObjects,
} from "./objects.ts";
import { committedNotes } from "./outbox.ts";

// How long a channel waits for "deliver" before checking Postgres itself.
const BACKSTOP_DELAY_MS = 5_000;

// How long a note may stay uncommitted before it's taken as rolled back.
const GIVE_UP_AFTER_MS = 60_000;

// How many channels one socket may listen to: each is an object somewhere.
const MOST_CHANNELS_PER_SOCKET = 500;

// The realtime objects, from an object's own ctx.exports.
type ObjectsFromStateInput = { state: DurableObjectState };
function objectsFromState(input: ObjectsFromStateInput): RealtimeObjects {
  const objects = realtimeObjectsFromExports({ exports: input.state.exports });
  if (objects === undefined) {
    throw new Error(
      'The API Worker must export VhsChannel and VhsPerson: export { VhsChannel, VhsPerson } from "@veritable/vhs/hono/realtime".',
    );
  }
  return objects;
}

// The name an object was made with: a channel's, or a person's.
type NameFromStateInput = { state: DurableObjectState };
function nameFromState(input: NameFromStateInput): string {
  const name = input.state.id.name;
  if (name === undefined) {
    throw new Error("Realtime objects are only reached by name.");
  }
  return name;
}

// A note waiting to be delivered, as the channel keeps it.
type PendingNote = {
  id: string;
  armed_at: number; // when expect armed it, in ms
};

// Which of these note ids Postgres has.
type CommittedIdsInput = { ids: Array<string> };

// A row of the channel's listener table.
type Listener = { person: string };

// One channel's object: who listens to it, and the notes on their way. It
// never holds data; it only says "this changed".
class VhsChannel extends DurableObject<unknown> {
  constructor(state: DurableObjectState, env: unknown) {
    super(state, env);
    state.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS listener (person TEXT PRIMARY KEY)",
    );
    state.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY, armed_at INTEGER NOT NULL)",
    );
  }

  // A person to poke whenever this channel changes, until they stop.
  addListener(input: AddListenerInput): void {
    this.ctx.storage.sql.exec(
      "INSERT OR IGNORE INTO listener (person) VALUES (?)",
      input.person,
    );
  }

  // Before the write commits: a note is coming. If "deliver" doesn't come
  // in time, the alarm checks Postgres and delivers it itself.
  async expect(input: NoteInput): Promise<void> {
    this.ctx.storage.sql.exec(
      "INSERT OR IGNORE INTO pending (id, armed_at) VALUES (?, ?)",
      input.id,
      Date.now(),
    );
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null) {
      await this.ctx.storage.setAlarm(Date.now() + BACKSTOP_DELAY_MS);
    }
  }

  // After the write commits: pokes everyone, once per note.
  async deliver(input: NoteInput): Promise<void> {
    const removed = this.ctx.storage.sql
      .exec("DELETE FROM pending WHERE id = ? RETURNING id", input.id)
      .toArray();
    if (removed.length === 0) {
      return; // the alarm got there first
    }
    await this.pokeListeners();
    await this.settleAlarm();
  }

  // The backstop: notes still pending were either committed by a Worker
  // that died, rolled back, or are in a transaction still open.
  async alarm(): Promise<void> {
    const pending = this.ctx.storage.sql
      .exec<PendingNote>("SELECT id, armed_at FROM pending")
      .toArray();
    const committed = await this.committedIds({
      ids: pending.map((note: PendingNote): string => {
        return note.id;
      }),
    });
    let changed = false;
    for (const note of pending) {
      const tooOld = Date.now() - note.armed_at > GIVE_UP_AFTER_MS;
      if (committed.includes(note.id)) {
        changed = true;
      }
      if (committed.includes(note.id) || tooOld) {
        this.ctx.storage.sql.exec("DELETE FROM pending WHERE id = ?", note.id);
      }
    }
    if (changed) {
      await this.pokeListeners();
    }
    await this.settleAlarm();
  }

  // Which ids Postgres has: the app's database, through the same binding.
  private async committedIds(input: CommittedIdsInput): Promise<Array<string>> {
    const database = databaseForRequest({ env: this.env });
    if (database === undefined) {
      throw new Error("Realtime needs the app's database: add DB.");
    }
    try {
      return await committedNotes({ db: database.db, ids: input.ids });
    } finally {
      await database.close();
    }
  }

  // An alarm only while notes are pending.
  private async settleAlarm(): Promise<void> {
    const left = this.ctx.storage.sql
      .exec("SELECT id FROM pending LIMIT 1")
      .toArray();
    if (left.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Date.now() + BACKSTOP_DELAY_MS);
  }

  // Pokes every listening person; one with no socket listening is let go.
  private async pokeListeners(): Promise<void> {
    const channel = nameFromState({ state: this.ctx });
    const objects = objectsFromState({ state: this.ctx });
    const listeners = this.ctx.storage.sql
      .exec<Listener>("SELECT person FROM listener")
      .toArray();
    await Promise.all(
      listeners.map(async (listener: Listener): Promise<void> => {
        try {
          const listening = await objects
            .person({ name: listener.person })
            .poke({ channel });
          if (!listening) {
            this.ctx.storage.sql.exec(
              "DELETE FROM listener WHERE person = ?",
              listener.person,
            );
          }
        } catch (error) {
          console.error(
            `Couldn't poke ${listener.person} about ${channel}:`,
            error,
          ); // they refetch on reconnect
        }
      }),
    );
  }
}

// What each socket remembers, through hibernation: the channels it hears,
// by the names its app used ("context", not context/<id>).
type SocketLabel = { channels: Array<string> };

// Sends a message, unless the socket is already closing.
type SendInput = {
  socket: WebSocket;
  message: PokedMessage;
};
function send(input: SendInput): void {
  try {
    input.socket.send(JSON.stringify(input.message));
  } catch {
    // a socket closing as we send: its app refetches when it reconnects
  }
}

// A channel's name, as a person's object is told it or works it out.
type ChannelInput = { channel: string };

// One person's object: the sockets of their open apps, hibernating, so an
// idle socket costs almost nothing. Pings are answered without waking it.
class VhsPerson extends DurableObject<unknown> {
  constructor(state: DurableObjectState, env: unknown) {
    super(state, env);
    state.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair(PING, PONG),
    );
  }

  // A socket from GET /api/socket, already checked by the API Worker.
  fetch(request: Request): Response {
    const upgrade = request.headers.get("upgrade");
    if (upgrade === null || upgrade.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket.", { status: 426 });
    }
    const pair = new WebSocketPair();
    const label: SocketLabel = { channels: [] };
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment(label);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // "listen": the socket hears these channels from now on. Each channel's
  // object learns this person listens. Anyone may listen: pokes carry no
  // data, and the refetch is where permissions are checked.
  async webSocketMessage(
    socket: WebSocket,
    data: string | ArrayBuffer,
  ): Promise<void> {
    if (typeof data !== "string") {
      return;
    }
    const channels = channelsFromText({ text: data, type: "listen" });
    if (channels === undefined) {
      return;
    }
    const person = nameFromState({ state: this.ctx });
    const objects = objectsFromState({ state: this.ctx });
    const label = socket.deserializeAttachment() as SocketLabel;
    const added: Array<string> = [];
    for (const channel of channels) {
      if (!isChannel({ name: channel })) {
        continue;
      }
      if (channel.startsWith(`${CONTEXT_CHANNEL}/`)) {
        continue; // another person's own channel
      }
      if (label.channels.includes(channel)) {
        continue;
      }
      if (label.channels.length >= MOST_CHANNELS_PER_SOCKET) {
        break;
      }
      label.channels.push(channel);
      added.push(channel);
    }
    socket.serializeAttachment(label); // before any wait, so no poke is missed
    for (const channel of added) {
      const name = this.serverChannel({ channel });
      if (name !== undefined) {
        await objects.channel({ name }).addListener({ person });
      }
    }
  }

  // The socket closed: close our side too.
  webSocketClose(socket: WebSocket, code: number, reason: string): void {
    let closeCode = code;
    if (code === 1005 || code === 1006 || code === 1015) {
      closeCode = 1000; // reserved codes say how it dropped; close() refuses them
    }
    socket.close(closeCode, reason);
  }

  // A channel changed: every socket hearing it is poked. Answers whether
  // any was, so the channel can stop poking a person who closed every app.
  poke(input: ChannelInput): boolean {
    const channel = this.appChannel({ channel: input.channel });
    let listening = false;
    for (const socket of this.ctx.getWebSockets()) {
      const label = socket.deserializeAttachment() as SocketLabel | null;
      if (label === null || !label.channels.includes(channel)) {
        continue;
      }
      listening = true;
      send({ socket, message: { type: "poked", channels: [channel] } });
    }
    return listening;
  }

  // The channel's object an app's channel goes to: "context" is this
  // person's own, context/<user id>; guests have none.
  private serverChannel(input: ChannelInput): string | undefined {
    if (input.channel !== CONTEXT_CHANNEL) {
      return input.channel;
    }
    const userId = userIdFromPerson({
      person: nameFromState({ state: this.ctx }),
    });
    return contextChannelForUser({ userId });
  }

  // The name the app knows a channel by: context/<user id> is "context".
  private appChannel(input: ChannelInput): string {
    if (input.channel.startsWith(`${CONTEXT_CHANNEL}/`)) {
      return CONTEXT_CHANNEL;
    }
    return input.channel;
  }
}

export { VhsChannel, VhsPerson };
