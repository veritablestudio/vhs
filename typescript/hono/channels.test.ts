import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  channelsForRequest,
  channelsHeader,
  deliverSaved,
} from "./channels.ts";
import type { Database } from "./database.ts";
import type { ChannelObject, RealtimeObjects } from "./objects.ts";
import { saveNote } from "./outbox.ts";

// The outbox, without Postgres: each saved note gets the next id.
vi.mock("./outbox.ts", () => {
  return { saveNote: vi.fn() };
});
const savedNotes = vi.mocked(saveNote);

// What each channel's object was asked, in order: "song expect note-1".
let asked: Array<string> = [];

// Realtime objects that only write down what they're asked.
function fakeObjects(): RealtimeObjects {
  return {
    channel: (details: { name: string }): ChannelObject => {
      return {
        expect: (note: { id: string }): Promise<void> => {
          asked.push(`${details.name} expect ${note.id}`);
          return Promise.resolve();
        },
        deliver: (note: { id: string }): Promise<void> => {
          asked.push(`${details.name} deliver ${note.id}`);
          return Promise.resolve();
        },
        addListener: (): Promise<void> => {
          return Promise.resolve();
        },
      };
    },
    person: (): never => {
      throw new Error("publishing never reaches a person directly");
    },
  };
}

// The database the request would use; publish only hands it on.
const REQUEST_DB = { name: "request database" } as unknown as Database;

// A request's channels, as a user or a guest, with or without realtime.
type ChannelsForInput = {
  userId: string | null;
  objects: RealtimeObjects | undefined;
};
function channelsFor(
  input: ChannelsForInput,
): ReturnType<typeof channelsForRequest> {
  return channelsForRequest({
    db: (): Database => {
      return REQUEST_DB;
    },
    objects: input.objects,
    userId: (): string | null => {
      return input.userId;
    },
  });
}

beforeEach(() => {
  asked = [];
  let count = 0;
  savedNotes.mockReset();
  savedNotes.mockImplementation((): Promise<string> => {
    count += 1;
    return Promise.resolve(`note-${count}`);
  });
});

describe("publish", () => {
  it("saves a note for the channel and each parent, and arms each", async () => {
    const request = channelsFor({ userId: "jon", objects: fakeObjects() });
    await request.channels.publish({ channel: "song/30-90" });
    expect(savedNotes.mock.calls).toEqual([
      [{ writer: REQUEST_DB, channel: "song", userId: "jon" }],
      [{ writer: REQUEST_DB, channel: "song/30-90", userId: "jon" }],
    ]);
    expect(asked).toEqual(["song expect note-1", "song/30-90 expect note-2"]);
    expect(channelsHeader({ published: request.published })).toBe(
      "song,song/30-90",
    );
  });

  it("writes the note in the write's own transaction", async () => {
    const transaction = { name: "transaction" } as unknown as Database;
    const request = channelsFor({ userId: "jon", objects: fakeObjects() });
    await request.channels.publish({ channel: "song", transaction });
    expect(savedNotes.mock.calls[0]?.[0].writer).toBe(transaction);
  });

  it("sends a user's context to their own channel", async () => {
    const request = channelsFor({ userId: "jon", objects: fakeObjects() });
    await request.channels.publish({ channel: "context" });
    expect(asked).toEqual(["context/jon expect note-1"]);
    expect([...request.published]).toEqual(["context"]);
  });

  it("keeps a guest's context to the header", async () => {
    const request = channelsFor({ userId: null, objects: fakeObjects() });
    await request.channels.publish({ channel: "context" });
    expect(savedNotes).not.toHaveBeenCalled();
    expect([...request.published]).toEqual(["context"]);
  });

  it("only names channels in the header when there's no realtime", async () => {
    const request = channelsFor({ userId: "jon", objects: undefined });
    await request.channels.publish({ channel: "song" });
    expect(savedNotes).not.toHaveBeenCalled();
    expect([...request.published]).toEqual(["song"]);
  });
});

describe("deliverSaved", () => {
  it("delivers every saved note to its channel", async () => {
    const objects = fakeObjects();
    const request = channelsFor({ userId: "jon", objects });
    await request.channels.publish({ channel: "song/30-90" });
    asked = [];
    await deliverSaved({ objects, saved: request.saved });
    expect(asked.sort()).toEqual([
      "song deliver note-1",
      "song/30-90 deliver note-2",
    ]);
  });

  it("leaves a failed delivery to the channel's alarm", async () => {
    const failing: RealtimeObjects = {
      channel: (): ChannelObject => {
        return {
          expect: (): Promise<void> => {
            return Promise.resolve();
          },
          deliver: (): Promise<void> => {
            return Promise.reject(new Error("the object restarted"));
          },
          addListener: (): Promise<void> => {
            return Promise.resolve();
          },
        };
      },
      person: (): never => {
        throw new Error("unused");
      },
    };
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await deliverSaved({
      objects: failing,
      saved: [{ channel: "song", id: "note-1" }],
    });
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});
