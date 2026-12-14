import { CHANNELS_HEADER } from "../client/client.ts";
import { CONTEXT_CHANNEL, isChannel } from "../client/realtime.ts";
import type { Database } from "./database.ts";
import { contextChannelForUser, type RealtimeObjects } from "./objects.ts";
import { saveNote, type Writer } from "./outbox.ts";

// A channel and every channel above it: "song/30-90" is song, song/30-90.
type ChannelAndParentsInput = { channel: string };
function channelAndParents(input: ChannelAndParentsInput): Array<string> {
  const parts = input.channel.split("/");
  return parts.map((_part: string, index: number): string => {
    return parts.slice(0, index + 1).join("/");
  });
}

// What a service names when its write changes a channel's data, and the
// write's transaction, so the note commits with the data.
type PublishInput = {
  channel: string;
  transaction?: Writer; // leave out only when the write isn't yours (auth)
};

// resources.channels: where a service says what its write changed.
type ChannelsResource = {
  publish: (input: PublishInput) => Promise<void>;
};

// A note saved in the outbox, to deliver once the response is sent.
type SavedNote = {
  channel: string; // the channel's object: context/<id>, not "context"
  id: string;
};

// The channels resource for one request: what it published (for the
// response's header) and the notes to deliver after the response.
type RequestChannels = {
  channels: ChannelsResource;
  published: Set<string>;
  saved: Array<SavedNote>;
};

// What publishing needs from the request: its database, its realtime
// objects (none in a test without workerd), and who is asking.
type ChannelsForRequestInput = {
  db: () => Database;
  objects: RealtimeObjects | undefined;
  userId: () => string | null; // read when publishing: the context comes later
};
function channelsForRequest(input: ChannelsForRequestInput): RequestChannels {
  const published = new Set<string>();
  const saved: Array<SavedNote> = [];

  // Saves the note and arms the channel's alarm, both before the write
  // commits; a channel's parents hear it too: song/30-90 tells song.
  async function publish(publishInput: PublishInput): Promise<void> {
    if (!isChannel({ name: publishInput.channel })) {
      throw new Error(
        `"${publishInput.channel}" can't be a channel: use letters, digits, - _ . : and / between parts, like "song/30-90".`,
      );
    }
    for (const channel of channelAndParents({
      channel: publishInput.channel,
    })) {
      published.add(channel);
      if (input.objects === undefined) {
        continue; // no realtime here: the header still tells this tab
      }
      const userId = input.userId();
      let name: string | undefined = channel;
      if (channel === CONTEXT_CHANNEL) {
        name = contextChannelForUser({ userId });
      }
      if (name === undefined) {
        continue; // a guest's context: only this tab, through the header
      }
      let writer: Writer = input.db();
      if (publishInput.transaction !== undefined) {
        writer = publishInput.transaction;
      }
      const id = await saveNote({ writer, channel: name, userId });
      await input.objects.channel({ name }).expect({ id });
      saved.push({ channel: name, id });
    }
  }
  return { channels: { publish }, published, saved };
}

// After the response: each saved note goes to its channel's object, which
// pokes everyone listening. A failure here is caught by the alarm.
type DeliverSavedInput = {
  objects: RealtimeObjects | undefined;
  saved: Array<SavedNote>;
};
async function deliverSaved(input: DeliverSavedInput): Promise<void> {
  const objects = input.objects;
  if (objects === undefined) {
    return;
  }
  await Promise.all(
    input.saved.map(async (note: SavedNote): Promise<void> => {
      try {
        await objects.channel({ name: note.channel }).deliver({ id: note.id });
      } catch (error) {
        console.error(
          `Couldn't deliver ${note.channel}; its alarm will:`,
          error,
        );
      }
    }),
  );
}

// The response header naming what the request published: the channels,
// sorted, with commas between. Undefined when it published nothing.
type ChannelsHeaderInput = { published: Set<string> };
function channelsHeader(input: ChannelsHeaderInput): string | undefined {
  if (input.published.size === 0) {
    return undefined;
  }
  return [...input.published].sort().join(",");
}

export {
  CHANNELS_HEADER,
  channelsForRequest,
  channelsHeader,
  deliverSaved,
  type ChannelsResource,
  type PublishInput,
};
