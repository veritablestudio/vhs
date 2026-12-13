import { CHANNELS_HEADER } from "../client/client.ts";

// What a channel's name may hold, so it travels in a header untouched.
const CHANNEL_PATTERN = /^[A-Za-z0-9_.:-]+(\/[A-Za-z0-9_.:-]+)*$/;

// A channel and every channel above it: "song/30-90" is song, song/30-90.
type ChannelAndParentsInput = { channel: string };
function channelAndParents(input: ChannelAndParentsInput): Array<string> {
  const parts = input.channel.split("/");
  return parts.map((_part: string, index: number): string => {
    return parts.slice(0, index + 1).join("/");
  });
}

// What a service names when its write changes a channel's data.
type PublishInput = { channel: string };

// resources.channels: where a service says what its write changed.
type ChannelsResource = {
  publish: (input: PublishInput) => void;
};

// The channels resource for one request, and what it has published so far.
type RequestChannels = {
  channels: ChannelsResource;
  published: Set<string>;
};
function channelsForRequest(): RequestChannels {
  const published = new Set<string>();
  // Tells everyone holding a channel's data that it changed, after the
  // write commits. A channel's parents hear it too: song/30-90 tells song.
  function publish(input: PublishInput): void {
    if (!CHANNEL_PATTERN.test(input.channel)) {
      throw new Error(
        `"${input.channel}" can't be a channel: use letters, digits, - _ . : and / between parts, like "song/30-90".`,
      );
    }
    for (const channel of channelAndParents({ channel: input.channel })) {
      published.add(channel);
    }
  }
  return { channels: { publish }, published };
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
  type ChannelsResource,
};
