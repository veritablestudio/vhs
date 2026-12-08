# VHS

Building blocks for realtime apps on Cloudflare Durable Objects, in
TypeScript and Swift.

Install it once. Load only the tapes you need. Each tape is its own entry
point (a subpath export), so importing one never loads the others.

    pnpm add @veritablestudio/vhs

    import { success, failure } from "@veritablestudio/vhs/result"

## Tapes

- `result`: a call's outcome, a value or an `AppError`. Errors have a
  category, a code and a message, with defaults per category.

More tapes (`realtime`, `ai`, `agent`) are coming. Each one is extracted
from a real app, not designed ahead of time.

## Develop

    pnpm install
    pnpm tsc --noEmit
    pnpm vp lint
    pnpm vp fmt --check
    pnpm vp test
