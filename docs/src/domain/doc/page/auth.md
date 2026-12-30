---
description: Sign in with an email code, through plain Better Auth, as resources.auth.
group: Build
order: 9
---

# Auth

Sign-in is [Better Auth](https://www.better-auth.com), configured the way its
docs show. vhs builds it once per request as `resources.auth`, next to
`resources.db`, and keeps who's signed in on every page with `useContext()`.

Everything below is your app's code, in one domain: `src/domain/auth/`.

## Set it up

Install Better Auth, then add a secret and a rate limit to the API Worker:

```ts [cloudflare.config.ts]
export const api = defineWorker({
  // ...
  env: {
    // ...
    BETTER_AUTH_SECRET: bindings.secret(),
    CODE_LIMIT: bindings.rateLimit({
      namespace: "1001", // unique in your Cloudflare account
      simple: { limit: 5, period: 60 }, // 5 codes per email per minute
    }),
  },
});
```

Locally, put the secret in `.env`, which git ignores. Make one with
`openssl rand -base64 32`:

```sh [.env]
BETTER_AUTH_SECRET=...
```

## Your Better Auth

`createAuth` is plain Better Auth config. Add plugins as its docs show them:

```ts [src/domain/auth/auth.service.ts]
function createAuth(input: CreateAuthInput<Env>) {
  return betterAuth({
    baseURL: input.baseUrl,
    secret: input.resources.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(input.resources.db, {
      provider: "pg",
      schema: {
        user: userTable,
        session: sessionTable,
        account: accountTable,
        verification: verificationTable,
      },
    }),
    rateLimit: { enabled: false }, // yours runs on Cloudflare instead
    plugins: [
      emailOTP({
        sendVerificationOTP: async ({ email, otp }) => {
          await input.resources.email.send({
            to: email,
            subject: `${otp} is your code`,
            text: `Your code is ${otp}.`,
          });
        },
      }),
      bearer(),
      admin(),
    ],
  });
}
```

Hand it to the server:

```ts [src/app/api.worker.ts]
export default createServer({ routes, auth: createAuth, contextFromRequest });
```

It's built from the other resources (database, email, env) and the
address the request came in on. vhs builds it the first time something uses
it, then keeps it for the rest of the request.

Better Auth's tables live in `auth.sql.ts`, written out like any other
table, so a new plugin's columns go there and into a migration.

## Routes

Signing in and out set cookies, so they happen in routes, which put Better
Auth's headers on the response with `appendHeaders`:

```ts [src/domain/auth/auth.route.ts]
.post("/session", zValidator("json", AuthSessionCreateInput), async (c) => {
  const signedIn = await resultFromAuth({
    call: async () => {
      return await c.var.resources.auth.api.signInEmailOTP({
        body: c.req.valid("json"),
        headers: c.req.raw.headers,
        returnHeaders: true,
      });
    },
  });
  if (!signedIn.ok) {
    return jsonFromResult<undefined>({ c, result: signedIn });
  }
  appendHeaders({ c, headers: signedIn.value.headers });
  c.var.resources.channels.publish({ channel: "context" });
  return jsonFromResult({ c, result: success({ value: undefined }) });
})
```

- `resultFromAuth` turns Better Auth's errors into a failed `Result` with
  its own code, like `INVALID_OTP`.
- Publishing `context` tells the page who it is has changed.

Pages call the generated client, like any other domain:

```ts
await auth.code.create({ email });
await auth.session.create({ email, otp });
await auth.session.remove();
```

## Who is asking

`contextFromRequest` reads the session and returns your context, plus the
headers Better Auth sent back. Reading a session can extend it, and the
fresh cookie has to reach the browser:

```ts [src/app/api.worker.ts]
async function contextFromRequest(
  input: ContextFromRequestInput<AppResources>,
) {
  const { headers, response: session } =
    await input.resources.auth.api.getSession({
      headers: input.request.headers,
      returnHeaders: true,
    });
  if (session === null) {
    return { context: GUEST, headers };
  }
  return { context: { user: userFrom({ session }) }, headers };
}
```

On the page, `useContext()` refetches when a response publishes `context`
(signing in, signing out) and when the tab comes back into view.

## Rate limits

Sending a code costs an email, so `sendCode` checks the rate limit first:

```ts [src/domain/auth/auth.service.ts]
const { success: allowed } = await resources.env.CODE_LIMIT.limit({
  key: input.email,
});
if (!allowed) {
  return failure({
    category: "rateLimited",
    message: "Too many codes. Try again in a minute.",
  });
}
```

Cloudflare counts per location and roughly, which is right for stopping
abuse. Key on something stable, like the email, not the IP address: many
people share one IP. Wrong codes are already limited by Better Auth: 3 per
code.

## Apps

Signing in also returns a `set-auth-token` header. The iOS app sends it
back as `Authorization: Bearer <token>`, with no cookies.

## In tests

Tests run the whole sign-in against real Better Auth and Postgres, reading
each code from the email that was kept:

```ts [src/domain/auth/auth.test.ts]
const api = await testServer({
  server,
  env: {
    BETTER_AUTH_SECRET: "a-test-secret...",
    CODE_LIMIT: testRateLimit({ limit: 5 }),
  },
});
await auth.code.create({ email: "jon@superbia.example" });
const code = api.emails.at(-1)?.text.match(/\d{6}/)?.[0];
```

## In production

Set the secret on the API Worker once, from the Cloudflare dashboard (the
Worker, then Settings, then Variables and Secrets) or with:

```sh
pnpm vp exec cf workers secrets update BETTER_AUTH_SECRET --worker superbia-api --type secret_text --text "<secret>"
```

## Under the hood

- Writes a browser sends from another site are turned away with a 403, so
  a page elsewhere can't act with your cookies. Apps and scripts send no
  `Origin` and no cookies, so they pass.
- Better Auth's own rate limiter keeps counts in memory, which on Workers is
  split across many isolates, so it's off. Cloudflare's binding counts
  instead.
- Sessions are checked against the database on every request, so signing
  out and bans take effect at once.
