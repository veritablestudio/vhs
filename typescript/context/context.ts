// A context is the app's own plain data: who is asking, in which world. Each
// app declares its shape in src/app/context.ts; VHS only carries it around.

// The header a context rides in when a Worker calls a Durable Object.
const CONTEXT_HEADER = "x-vhs-context";

// How the API Worker builds a context, once per request.
type ContextFromRequestInput = {
  request: Request;
  env: unknown;
};
type ContextFromRequest<AppContext> = (
  input: ContextFromRequestInput,
) => AppContext | Promise<AppContext>;

// A context as header text: JSON, escaped so any name fits in a header.
type EncodeContextInput<AppContext> = { context: AppContext };
function encodeContext<AppContext>(
  input: EncodeContextInput<AppContext>,
): string {
  return encodeURIComponent(JSON.stringify(input.context));
}

// The context back from header text, or undefined if it's missing or broken.
type DecodeContextInput = { text: string | null };
function decodeContext<AppContext>(
  input: DecodeContextInput,
): AppContext | undefined {
  if (input.text === null) {
    return undefined;
  }
  try {
    return JSON.parse(decodeURIComponent(input.text)) as AppContext;
  } catch {
    return undefined;
  }
}

export {
  CONTEXT_HEADER,
  decodeContext,
  encodeContext,
  type ContextFromRequest,
  type ContextFromRequestInput,
};
