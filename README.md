# VHS

Building blocks for realtime apps on Cloudflare Durable Objects, in
TypeScript and Swift.

Install it once. Load only the tapes you need. Each tape is its own entry
point (a subpath export), so importing one never loads the others.

    pnpm add @veritable/vhs

    import { success, failure } from "@veritable/vhs/result"

## Tapes

- `result`: a call's outcome, a value or an `AppError`. Errors have a
  category, a code and a message, with defaults per category.
- `result/http`: turns a `Result` into an HTTP `Response` on the server, and
  back into a `Result` on the client.

More tapes (`realtime`, `ai`, `agent`) are coming. Each one is extracted
from a real app, not designed ahead of time.

## Develop

    pnpm install
    pnpm tsc --noEmit
    pnpm vp lint
    pnpm vp fmt --check
    pnpm vp test
