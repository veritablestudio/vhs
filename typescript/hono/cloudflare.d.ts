// The few workerd types realtime.ts uses, for VHS's own typecheck, which
// has the browser's types, not Cloudflare's. Apps have the real ones.
/* oxlint-disable typescript/consistent-type-definitions -- merging needs interface */

declare module "cloudflare:workers" {
  // Every Durable Object extends it: its state as ctx, the Worker's env.
  abstract class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
  }
}

// A Durable Object's state: its id, storage, sockets and ctx.exports.
type DurableObjectState = {
  readonly id: { readonly name?: string };
  readonly exports: unknown;
  readonly storage: {
    sql: {
      exec: <Row = Record<string, unknown>>(
        query: string,
        ...bindings: Array<unknown>
      ) => { toArray: () => Array<Row> };
    };
    getAlarm: () => Promise<number | null>;
    setAlarm: (scheduledTime: number) => Promise<void>;
    deleteAlarm: () => Promise<void>;
  };
  acceptWebSocket: (socket: WebSocket) => void;
  getWebSockets: () => Array<WebSocket>;
  setWebSocketAutoResponse: (pair: WebSocketRequestResponsePair) => void;
};

// A request and the answer workerd gives it without waking the object.
declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string);
}

// Two connected sockets: one answers the client, one stays with us.
declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}

// workerd's additions to the browser's WebSocket and Response.
interface WebSocket {
  accept: () => void; // starts our side of a pair, outside hibernation
  serializeAttachment: (value: unknown) => void;
  deserializeAttachment: () => unknown;
}
interface ResponseInit {
  webSocket?: WebSocket | null;
}
