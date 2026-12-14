import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { connectSocket, retryDelay, socketUrlForPage } from "./socket.ts";

// A socket the test drives: it opens, hears and closes when told to.
type FakeSocket = {
  readyState: number;
  sent: Array<string>;
  closed: boolean;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: (() => void) | null;
  send: (data: string) => void;
  close: () => void;
};
function fakeSocket(): FakeSocket {
  const socket: FakeSocket = {
    readyState: WebSocket.CONNECTING,
    sent: [],
    closed: false,
    onopen: null,
    onmessage: null,
    onclose: null,
    send: (data: string): void => {
      socket.sent.push(data);
    },
    close: (): void => {
      socket.closed = true;
      socket.readyState = WebSocket.CLOSED;
    },
  };
  return socket;
}

// Opens a fake socket as the server would.
type OpenInput = { socket: FakeSocket | undefined };
function open(input: OpenInput): void {
  if (input.socket === undefined) {
    throw new Error("No socket was made.");
  }
  input.socket.readyState = WebSocket.OPEN;
  input.socket.onopen?.();
}

let sockets: Array<FakeSocket> = [];
let opened = 0;
let poked: Array<Array<string>> = [];

function connect(): ReturnType<typeof connectSocket> {
  return connectSocket({
    url: "wss://superbia.example/api/socket",
    createSocket: (): WebSocket => {
      const socket = fakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    onOpen: (): void => {
      opened += 1;
    },
    onPoked: (details: { channels: Array<string> }): void => {
      poked.push(details.channels);
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0);
  sockets = [];
  opened = 0;
  poked = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("connectSocket", () => {
  it("listens once open, and hears pokes", () => {
    const connection = connect();
    open({ socket: sockets[0] });
    expect(opened).toBe(1);
    connection.listen({ channels: ["song"] });
    expect(sockets[0]?.sent).toEqual(['{"type":"listen","channels":["song"]}']);
    sockets[0]?.onmessage?.({ data: '{"type":"poked","channels":["song"]}' });
    expect(poked).toEqual([["song"]]);
  });

  it("pings, and reopens when no pong comes back", () => {
    connect();
    open({ socket: sockets[0] });
    vi.advanceTimersByTime(30_000);
    expect(sockets[0]?.sent).toEqual(["ping"]);
    vi.advanceTimersByTime(10_000);
    expect(sockets[0]?.closed).toBe(true);
    vi.advanceTimersByTime(1_000); // the first retry's delay
    expect(sockets).toHaveLength(2);
  });

  it("stays when the pong arrives", () => {
    connect();
    open({ socket: sockets[0] });
    vi.advanceTimersByTime(30_000);
    sockets[0]?.onmessage?.({ data: "pong" });
    vi.advanceTimersByTime(10_000);
    expect(sockets[0]?.closed).toBe(false);
    expect(sockets).toHaveLength(1);
  });

  it("waits longer after each failed reconnect", () => {
    connect();
    sockets[0]?.onclose?.();
    vi.advanceTimersByTime(1_000);
    expect(sockets).toHaveLength(2);
    sockets[1]?.onclose?.();
    vi.advanceTimersByTime(1_999);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);
  });

  it("reconnects at once when asked, closing the old socket", () => {
    const connection = connect();
    open({ socket: sockets[0] });
    connection.reconnect();
    expect(sockets[0]?.closed).toBe(true);
    expect(sockets).toHaveLength(2);
  });
});

describe("retryDelay", () => {
  it("doubles from a second up to thirty, plus jitter", () => {
    expect(retryDelay({ attempt: 0, random: 0 })).toBe(1_000);
    expect(retryDelay({ attempt: 2, random: 0.5 })).toBe(4_500);
    expect(retryDelay({ attempt: 10, random: 0 })).toBe(30_000);
  });
});

describe("socketUrlForPage", () => {
  it("is the same site's /api/socket, over wss:// or ws://", () => {
    expect(socketUrlForPage({ pageUrl: "https://superbia.example/song" })).toBe(
      "wss://superbia.example/api/socket",
    );
    expect(socketUrlForPage({ pageUrl: "http://localhost:5173/" })).toBe(
      "ws://localhost:5173/api/socket",
    );
  });
});
