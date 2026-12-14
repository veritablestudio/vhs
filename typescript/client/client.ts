import { resultFromResponse } from "../result/http.ts";
import { failure, type Result } from "../result/index.ts";

// Where requests go and what sends them. In the browser the API is on the
// same site, so the default is "" (relative URLs) and the browser's fetch;
// a terminal app or a build sets its own.
type ApiConfig = {
  baseUrl: string;
  fetch: typeof fetch;
};
const config: ApiConfig = {
  baseUrl: "",
  fetch: (...args: Parameters<typeof fetch>): ReturnType<typeof fetch> => {
    return fetch(...args); // looked up on each call, so tests can swap it
  },
};

// The response header that lists what a request changed: "song,song/30-90".
const CHANNELS_HEADER = "vhs-channels";

// Where news of changed channels came from: this tab's own write (a
// response's header), the socket, or another tab of the same browser.
type ChannelsSource = "response" | "socket" | "tab";

// Who hears about changed channels: the store, which refetches what they hold.
type ChannelsListener = (details: {
  channels: Array<string>;
  source: ChannelsSource;
}) => void;
const channelsListeners = new Set<ChannelsListener>();

// Hears every response's changed channels; the answer stops listening.
type ListenForChannelsInput = { listener: ChannelsListener };
function listenForChannels(input: ListenForChannelsInput): () => void {
  channelsListeners.add(input.listener);
  return (): void => {
    channelsListeners.delete(input.listener);
  };
}

// Tells every listener these channels changed.
type AnnounceChannelsInput = {
  channels: Array<string>;
  source: ChannelsSource;
};
function announceChannels(input: AnnounceChannelsInput): void {
  for (const listener of channelsListeners) {
    listener({ channels: input.channels, source: input.source });
  }
}

// Tells the listeners which channels a response named, if it named any.
type TellChannelsInput = { response: Response };
function tellChannels(input: TellChannelsInput): void {
  const header = input.response.headers.get(CHANNELS_HEADER);
  if (header === null || header.length === 0) {
    return;
  }
  announceChannels({ channels: header.split(","), source: "response" });
}

// Points every generated client somewhere else, once, at startup.
type ConfigureInput = Partial<ApiConfig>;
function configure(input: ConfigureInput): void {
  if (input.baseUrl !== undefined) {
    config.baseUrl = input.baseUrl.replace(/\/$/, "");
  }
  if (input.fetch !== undefined) {
    config.fetch = input.fetch;
  }
}

// One path part, encoded, so a slug like "a/b" stays one part.
type SegmentInput = { value: string };
function segment(input: SegmentInput): string {
  return encodeURIComponent(input.value);
}

// A path with its query: undefined values are left out.
type UrlInput = {
  path: string;
  query?: Record<string, string | undefined>;
};
function url(input: UrlInput): string {
  const search = new URLSearchParams();
  if (input.query !== undefined) {
    for (const [key, value] of Object.entries(input.query)) {
      if (value !== undefined) {
        search.set(key, value);
      }
    }
  }
  const text = search.toString();
  if (text.length === 0) {
    return config.baseUrl + input.path;
  }
  return `${config.baseUrl}${input.path}?${text}`;
}

// One HTTP request to the API, answered as a Result. Every generated client
// function is one of these. It never throws: a network error, or a body
// that isn't a Result, comes back as a failure too.
type RequestInput = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string; // "/api/song/sunday"
  query?: Record<string, string | undefined>;
  body?: unknown; // sent as JSON
};
async function request<Value>(input: RequestInput): Promise<Result<Value>> {
  const init: RequestInit = { method: input.method };
  if (input.body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(input.body);
  }
  let response: Response;
  try {
    response = await config.fetch(
      url({ path: input.path, query: input.query }),
      init,
    );
  } catch {
    return failure({ category: "unavailable", code: "networkError" });
  }
  tellChannels({ response });
  const result = await resultFromResponse({ response });
  return result as Result<Value>; // the generator typed Value from the route
}

// The id of the script tag the web Worker puts the context in, on a page
// it sends as the shell, so the app's first draw already knows who this is.
const SAVED_CONTEXT_ID = "vhs-context";

// Who this is, as the API sees it: GET /api/context. The web app and Swift's
// API.shared.context(as:) both ask this way.
async function requestContext<AppContext>(): Promise<Result<AppContext>> {
  return await request<AppContext>({ method: "GET", path: "/api/context" });
}

export {
  announceChannels,
  CHANNELS_HEADER,
  configure,
  listenForChannels,
  request,
  requestContext,
  SAVED_CONTEXT_ID,
  segment,
  url,
  type ChannelsListener,
  type ChannelsSource,
  type RequestInput,
};
