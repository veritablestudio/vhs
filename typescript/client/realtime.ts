// What travels on the one socket. Runs anywhere: the API Worker, the
// browser, a script. Pokes carry no data; the client refetches over HTTP.

// Where every app's socket opens: GET /api/socket, upgraded.
const SOCKET_PATH = "/api/socket";

// Who this is: each person's own channel. Publishing it makes every one of
// their open apps refetch the context.
const CONTEXT_CHANNEL = "context";

// What a channel's name may hold, so it travels in a header untouched.
const CHANNEL_PATTERN = /^[A-Za-z0-9_.:-]+(\/[A-Za-z0-9_.:-]+)*$/;

// Whether a name can be a channel: "song/30-90" can, "song/30 90" can't.
type IsChannelInput = { name: string };
function isChannel(input: IsChannelInput): boolean {
  return CHANNEL_PATTERN.test(input.name);
}

// Some channels: what to listen to, or what was poked.
type ChannelsInput = { channels: Array<string> };

// The client asks to be poked about these channels.
type ListenMessage = {
  type: "listen";
  channels: Array<string>;
};

// The server says these channels changed.
type PokedMessage = {
  type: "poked";
  channels: Array<string>;
};

// A keepalive: the client sends "ping", the server answers "pong" without
// waking the person's object.
const PING = "ping";
const PONG = "pong";

// The channels in a message of this type, or undefined when the text isn't
// one: a socket hears whatever is sent to it.
type ChannelsFromTextInput = {
  text: string;
  type: "listen" | "poked";
};
function channelsFromText(
  input: ChannelsFromTextInput,
): Array<string> | undefined {
  let parsed: unknown = undefined;
  try {
    parsed = JSON.parse(input.text);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return undefined;
  }
  if (!("type" in parsed) || parsed.type !== input.type) {
    return undefined;
  }
  if (!("channels" in parsed) || !Array.isArray(parsed.channels)) {
    return undefined;
  }
  const channels: Array<string> = [];
  for (const channel of parsed.channels) {
    if (typeof channel === "string") {
      channels.push(channel);
    }
  }
  return channels;
}

export {
  channelsFromText,
  CONTEXT_CHANNEL,
  isChannel,
  PING,
  PONG,
  SOCKET_PATH,
  type ChannelsInput,
  type ListenMessage,
  type PokedMessage,
};
