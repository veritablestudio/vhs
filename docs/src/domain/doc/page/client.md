---
title: Clients
description: The TypeScript and Swift functions VHS writes from your routes.
group: Build
order: 5
---

# Clients

You never write fetch calls. VHS reads each domain's routes and writes a
client for them: one function per route, with its types.

```ts
import { song } from "../song.client.ts";

const songs = await song.list();
const sunday = await song.read({ slug: "sunday" });

if (!sunday.ok) {
  console.log(sunday.error.message);
}
```

The client is rewritten every time you save a route. Change what a route
takes or returns, and every page that calls it shows a type error right away.

## A call never throws

Every call returns a `Result`. A network error, a server error or an answer
that isn't a `Result` all come back as `{ ok: false, error }`, so there's one
way to handle failure.

## Outside the browser

In the browser, calls go to the same site. Anywhere else, like a script or a
test, point the client at the API once:

```ts
import { configure } from "@veritable/vhs";

configure({ baseUrl: "https://superbia.example" });
```

## Swift

Add a `Package.swift` to the app, and VHS writes a Swift client beside each
TypeScript one, `song.client.swift`. The same functions, the same names:

```swift
API.shared.configure(baseURL: URL(string: "https://superbia.example")!)

let songs = await song.list()
let context = await API.shared.context(as: Context.self)
```

Each call returns `Result<Value, AppError>`, and every type a route sends
becomes a `Codable` struct. Strings, numbers, booleans, arrays, records,
optionals and string unions all translate. Anything JSON can't carry, like a
`Date` or a `Map`, stops the build and names the route that sent it.

`src/app/context.swift` you write by hand, since it holds logic like
`isAdmin`. The build checks its fields match `context.ts` and prints the
Swift to write when they don't.

## Under the hood

VHS asks TypeScript what each route takes and returns, then writes those
types out in full. The client imports nothing from Hono or your server code,
so it stays small and safe to send to the browser.

Generated files are committed to your repo, like `route.d.ts`, so you can
read them and see exactly what changed in a review.
