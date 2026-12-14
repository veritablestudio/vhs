import { announceChannels, listenForChannels } from "./client.ts";
import {
  channelsFromText,
  CONTEXT_CHANNEL,
  PING,
  PONG,
  SOCKET_PATH,
  type ChannelsInput,
  type ListenMessage,
} from "./realtime.ts";

// The socket's address for a page: the same site, ws:// or wss://.
type SocketUrlForPageInput = { pageUrl: string };
function socketUrlForPage(input: SocketUrlForPageInput): string {
  const url = new URL(SOCKET_PATH, input.pageUrl);
  if (url.protocol === "https:") {
    url.protocol = "wss:";
    return url.toString();
  }
  url.protocol = "ws:";
  return url.toString();
}

// A ping every 30 seconds; no pong within 10 means the socket is dead.
const PING_EVERY_MS = 30_000;
const PONG_WITHIN_MS = 10_000;

// Reconnects wait 1 s, doubling to 30 s, plus up to 1 s of jitter, so a
// deploy doesn't bring every browser back at the same moment.
const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 30_000;
const JITTER_MS = 1_000;

// How long to wait before reconnecting attempt n (from 0).
type RetryDelayInput = {
  attempt: number;
  random: number; // 0 to 1
};
function retryDelay(input: RetryDelayInput): number {
  const doubled = FIRST_RETRY_MS * 2 ** input.attempt;
  return Math.min(LONGEST_RETRY_MS, doubled) + input.random * JITTER_MS;
}

// The address a socket is made for.
type CreateSocketInput = { url: string };

// One socket that stays open: pinged, and reopened when it drops.
type SocketConnection = {
  listen: (input: ChannelsInput) => void;
  reconnect: () => void; // now, as someone else: the context changed
  retryNow: () => void; // back online or visible: don't wait out the delay
};

// Where the socket goes, how to make one (a test passes its own), and what
// to do once it's open and when it's poked.
type ConnectSocketInput = {
  url: string;
  createSocket: (input: CreateSocketInput) => WebSocket;
  onOpen: () => void; // listen to everything again, refetch what's shown
  onPoked: (input: ChannelsInput) => void;
};
function connectSocket(input: ConnectSocketInput): SocketConnection {
  let socket: WebSocket | undefined = undefined;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined = undefined;
  let pingTimer: ReturnType<typeof setInterval> | undefined = undefined;
  let pongTimer: ReturnType<typeof setTimeout> | undefined = undefined;

  // Stops listening to the current socket and closes it.
  function drop(): void {
    clearInterval(pingTimer);
    clearTimeout(pongTimer);
    if (socket === undefined) {
      return;
    }
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.close();
    socket = undefined;
  }

  // The socket dropped: try again after a delay.
  function retryLater(): void {
    drop();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(
      open,
      retryDelay({ attempt, random: Math.random() }),
    );
    attempt += 1;
  }

  // Sends a ping; no pong in time means the socket is dead.
  function ping(): void {
    if (socket === undefined || socket.readyState !== WebSocket.OPEN) {
      return;
    }
    socket.send(PING);
    clearTimeout(pongTimer);
    pongTimer = setTimeout(retryLater, PONG_WITHIN_MS);
  }

  function open(): void {
    drop();
    const opened = input.createSocket({ url: input.url });
    socket = opened;
    opened.onopen = (): void => {
      attempt = 0;
      pingTimer = setInterval(ping, PING_EVERY_MS);
      input.onOpen();
    };
    opened.onmessage = (event: MessageEvent): void => {
      const text = String(event.data);
      if (text === PONG) {
        clearTimeout(pongTimer);
        return;
      }
      const channels = channelsFromText({ text, type: "poked" });
      if (channels !== undefined) {
        input.onPoked({ channels });
      }
    };
    opened.onclose = retryLater;
  }

  function listen(listenInput: ChannelsInput): void {
    if (socket === undefined || socket.readyState !== WebSocket.OPEN) {
      return; // onOpen sends everything once it's open
    }
    const message: ListenMessage = {
      type: "listen",
      channels: listenInput.channels,
    };
    socket.send(JSON.stringify(message));
  }

  function reconnect(): void {
    clearTimeout(retryTimer);
    attempt = 0;
    open();
  }

  function retryNow(): void {
    if (socket !== undefined) {
      return; // open, or opening
    }
    reconnect();
  }

  open();
  return { listen, reconnect, retryNow };
}

// What tabs of one browser tell each other: a follower's channels for the
// leader's socket, a poke for everyone, and "the socket opened again".
type TabMessage =
  | { type: "listen"; channels: Array<string> }
  | { type: "poked"; channels: Array<string> }
  | { type: "opened" };

// The browser's tools for one socket per browser: a lock that picks the
// leader tab, and a channel between tabs. Missing ones mean every tab is
// its own leader.
const LOCK_NAME = "vhs:realtime";

// The app's one socket, from any tab: listen to channels; pokes arrive as
// announced channels, like a response's header.
type Realtime = {
  listen: (input: ChannelsInput) => void;
};

// Starts realtime in this tab. The leader tab (whoever holds the lock)
// holds the socket; the others hand it their channels and hear its pokes.
// After every (re)connect, each tab refetches what it shows.
type StartRealtimeInput = {
  url: string; // "wss://superbia.example/api/socket"
  onOpened: () => void; // refetch what's on screen: a poke may have been missed
};
function startRealtime(input: StartRealtimeInput): Realtime {
  const wanted = new Set<string>(); // this tab's channels
  const leaderHeard = new Set<string>(); // every tab's, while this tab leads
  let connection: SocketConnection | undefined = undefined;
  let tabs: BroadcastChannel | undefined = undefined;
  if (typeof BroadcastChannel !== "undefined") {
    tabs = new BroadcastChannel(LOCK_NAME);
  }

  function tell(message: TabMessage): void {
    if (tabs !== undefined) {
      tabs.postMessage(message);
    }
  }

  // Every channel any tab wants: what the socket listens to after it opens.
  function allChannels(): Array<string> {
    return [...new Set([...wanted, ...leaderHeard])];
  }

  function becomeLeader(): void {
    connection = connectSocket({
      url: input.url,
      createSocket: (socketInput: CreateSocketInput): WebSocket => {
        return new WebSocket(socketInput.url);
      },
      onOpen: (): void => {
        if (connection !== undefined) {
          connection.listen({ channels: allChannels() });
        }
        tell({ type: "opened" });
        input.onOpened();
      },
      onPoked: (poked: ChannelsInput): void => {
        announceChannels({ channels: poked.channels, source: "socket" });
        tell({ type: "poked", channels: poked.channels });
      },
    });
  }

  if (tabs !== undefined) {
    tabs.onmessage = (event: MessageEvent<TabMessage>): void => {
      const message = event.data;
      if (message.type === "listen" && connection !== undefined) {
        for (const channel of message.channels) {
          leaderHeard.add(channel);
        }
        connection.listen({ channels: message.channels });
      }
      if (message.type === "poked") {
        announceChannels({ channels: message.channels, source: "tab" });
      }
      if (message.type === "opened") {
        tell({ type: "listen", channels: [...wanted] });
        input.onOpened();
      }
    };
  }

  // This tab's own writes reach the other tabs too; a changed context means
  // the socket must reopen as the new person, which the leader does.
  listenForChannels({
    listener: (announced): void => {
      if (announced.source === "response") {
        tell({ type: "poked", channels: announced.channels });
      }
      if (!announced.channels.includes(CONTEXT_CHANNEL)) {
        return;
      }
      if (connection !== undefined) {
        connection.reconnect();
      }
    },
  });

  // Back online, or back in view: reconnect now rather than after a delay.
  window.addEventListener("online", (): void => {
    if (connection !== undefined) {
      connection.retryNow();
    }
  });
  document.addEventListener("visibilitychange", (): void => {
    if (document.visibilityState !== "visible") {
      return;
    }
    if (connection !== undefined) {
      connection.retryNow();
    }
  });

  if (typeof navigator.locks === "undefined") {
    becomeLeader();
  } else {
    void navigator.locks.request(LOCK_NAME, (): Promise<void> => {
      becomeLeader();
      return new Promise((): void => {}); // held until this tab closes
    });
  }

  function listen(listenInput: ChannelsInput): void {
    const added = listenInput.channels.filter((channel: string): boolean => {
      return !wanted.has(channel);
    });
    if (added.length === 0) {
      return;
    }
    for (const channel of added) {
      wanted.add(channel);
    }
    if (connection !== undefined) {
      connection.listen({ channels: added });
      return;
    }
    tell({ type: "listen", channels: added });
  }

  return { listen };
}

export {
  connectSocket,
  retryDelay,
  socketUrlForPage,
  startRealtime,
  type Realtime,
  type SocketConnection,
};
