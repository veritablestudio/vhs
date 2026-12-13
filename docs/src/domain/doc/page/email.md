---
description: Send plain-text email from the API, printed locally and kept in tests.
group: Build
order: 8
---

# Email

The API sends email through Cloudflare's email binding. Locally nothing is
sent: each email prints in your terminal. In tests, each one is kept for the
test to read.

## Set it up

Add the `EMAIL` binding to the API Worker:

```ts [cloudflare.config.ts]
export const api = defineWorker({
  // ...
  env: {
    // ...
    EMAIL: bindings.sendEmail(),
  },
});
```

Then tell the server who emails come from:

```ts [src/app/api.worker.ts]
export default createServer<Context>({
  routes,
  email: { from: { email: "hello@superbia.example", name: "Superbia" } },
});
```

## Sending

A service sends with `resources.email`, from the address above:

```ts [src/domain/song/song.service.ts]
await resources.email.send({
  to: "jon@superbia.example",
  subject: "A new song",
  text: "Sunday was added.",
});
```

Emails are plain text for now.

## In tests

`testServer` keeps every email the API sends in `server.emails`, oldest
first, and sends none of them:

```ts [src/domain/song/song.test.ts]
const email = server.emails.at(-1);
expect(email?.subject).toBe("A new song");
```

## In production

Sending is part of [Cloudflare Email Service](https://developers.cloudflare.com/email-service/),
which is in beta. Sending to any address needs the Workers Paid plan. Before
the first deploy, add your domain under Email Service in the Cloudflare
dashboard, so Cloudflare can send from it.
