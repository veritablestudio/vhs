import { AsyncLocalStorage } from "node:async_hooks";
import type { Context, Next } from "hono";
import { CHANNELS_HEADER } from "../client/client.ts";

// What a channel's name may hold, so it travels in a header untouched.
const CHANNEL_PATTERN = /^[A-Za-z0-9_.:-]+(\/[A-Za-z0-9_.:-]+)*$/;

// The channels this request has published, kept apart for each request.
const requestChannels = new AsyncLocalStorage<Set<string>>();

// A channel and every channel above it: "song/30-90" is song, song/30-90.
type ChannelAndParentsInput = { channel: string };
function channelAndParents(input: ChannelAndParentsInput): Array<string> {
  const parts = input.channel.split("/");
  return parts.map((_part: string, index: number): string => {
    return parts.slice(0, index + 1).join("/");
  });
}

// Tells everyone holding a channel's data that it changed, after the write
// commits. A channel's parents hear it too: song/30-90 also tells song.
type PublishInput = { channel: string };
function publish(input: PublishInput): void {
  if (!CHANNEL_PATTERN.test(input.channel)) {
    throw new Error(
      `"${input.channel}" can't be a channel: use letters, digits, - _ . : and / between parts, like "song/30-90".`,
    );
  }
  const channels = requestChannels.getStore();
  if (channels === undefined) {
    return; // outside a request, like a script: nobody is listening
  }
  for (const channel of channelAndParents({ channel: input.channel })) {
    channels.add(channel);
  }
}

// The header's value: the channels, sorted, with commas between.
type HeaderFromChannelsInput = { channels: Set<string> };
function headerFromChannels(input: HeaderFromChannelsInput): string {
  return [...input.channels].sort().join(",");
}

// Collects what the request publishes, then names it in the response, so
// the writer's own screen refreshes without waiting for anyone else.
async function channelsMiddleware(c: Context, next: Next): Promise<void> {
  const channels = new Set<string>();
  await requestChannels.run(channels, next);
  if (channels.size === 0) {
    return;
  }
  c.header(CHANNELS_HEADER, headerFromChannels({ channels }));
}

export { channelsMiddleware, publish };
