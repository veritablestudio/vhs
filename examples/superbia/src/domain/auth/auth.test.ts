import {
  testRateLimit,
  testServer,
  type TestServer,
} from "@veritable/vhs/hono/test";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import server from "../../app/api.worker.ts";

// The real sign-in: Better Auth on this file's own database copy. Emails
// are caught, so the test reads each code the way a person would.
let api: TestServer;
beforeAll(async (): Promise<void> => {
  api = await testServer({
    server,
    env: {
      BETTER_AUTH_SECRET: "a-test-secret-that-is-long-enough-to-sign-cookies",
      CODE_LIMIT: testRateLimit({ limit: 5 }),
    },
  });
});
afterAll(async (): Promise<void> => {
  await api.close();
});

// A JSON request to the API, with any cookie or token it should carry.
type SendInput = {
  method: string;
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
};
async function send(input: SendInput): Promise<Response> {
  const headers: Record<string, string> = { ...input.headers };
  let body: string | undefined = undefined;
  if (input.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(input.body);
  }
  return await api.request({
    path: input.path,
    init: { method: input.method, headers, body },
  });
}

// Asks for a code, and reads it from the email that was sent.
type CodeForInput = { email: string };
async function codeFor(input: CodeForInput): Promise<string> {
  const response = await send({
    method: "POST",
    path: "/api/auth/code",
    body: { email: input.email },
  });
  expect(response.status).toBe(200);
  const email = api.emails.at(-1);
  expect(email?.to).toBe(input.email);
  const code = email?.text.match(/\d{6}/)?.[0];
  if (code === undefined) {
    throw new Error("The email had no code in it.");
  }
  return code;
}

// The Cookie header a browser would send back: each cookie's name=value.
type CookieFromInput = { response: Response };
function cookieFrom(input: CookieFromInput): string {
  return input.response.headers
    .getSetCookie()
    .map((cookie: string): string => {
      return cookie.split(";")[0] ?? "";
    })
    .join("; ");
}

// Who the API says this is, with these headers.
type WhoInput = { headers: Record<string, string> };
async function who(input: WhoInput): Promise<unknown> {
  const response = await send({
    method: "GET",
    path: "/api/context",
    headers: input.headers,
  });
  const body = (await response.json()) as { value: unknown };
  return body.value;
}

describe("signing in with an email code", () => {
  it("sends a code, signs in with it, and knows who this is", async () => {
    const code = await codeFor({ email: "jon@superbia.example" });
    const signedIn = await send({
      method: "POST",
      path: "/api/auth/session",
      body: { email: "jon@superbia.example", otp: code },
    });
    expect(signedIn.status).toBe(200);
    expect(signedIn.headers.get("vhs-channels")).toBe("context");
    const cookie = cookieFrom({ response: signedIn });
    expect(cookie).toContain("better-auth.session_token=");
    expect(await who({ headers: { cookie } })).toMatchObject({
      user: { email: "jon@superbia.example", name: "", role: "member" },
    });
  });

  it("hands apps a bearer token that works without cookies", async () => {
    const code = await codeFor({ email: "susan@superbia.example" });
    const signedIn = await send({
      method: "POST",
      path: "/api/auth/session",
      body: { email: "susan@superbia.example", otp: code },
    });
    const token = signedIn.headers.get("set-auth-token");
    expect(token).toBeTruthy();
    expect(
      await who({ headers: { authorization: `Bearer ${String(token)}` } }),
    ).toMatchObject({ user: { email: "susan@superbia.example" } });
  });

  it("refuses a wrong code, saying why", async () => {
    await codeFor({ email: "michael@superbia.example" });
    const response = await send({
      method: "POST",
      path: "/api/auth/session",
      body: { email: "michael@superbia.example", otp: "000000" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { category: "badRequest", code: "INVALID_OTP" },
    });
  });

  it("stops sending codes to one email after 5 a minute", async () => {
    for (let sent = 0; sent < 5; sent = sent + 1) {
      await codeFor({ email: "maureen@superbia.example" });
    }
    const response = await send({
      method: "POST",
      path: "/api/auth/code",
      body: { email: "maureen@superbia.example" },
    });
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { category: "rateLimited", code: "tooManyCodes" },
    });
  });

  it("signs out: the cookie is cleared and this is a guest again", async () => {
    const code = await codeFor({ email: "roger@superbia.example" });
    const signedIn = await send({
      method: "POST",
      path: "/api/auth/session",
      body: { email: "roger@superbia.example", otp: code },
    });
    const cookie = cookieFrom({ response: signedIn });
    const signedOut = await send({
      method: "DELETE",
      path: "/api/auth/session",
      headers: { cookie },
    });
    expect(signedOut.status).toBe(200);
    expect(signedOut.headers.get("vhs-channels")).toBe("context");
    expect(signedOut.headers.getSetCookie().join()).toContain("Max-Age=0");
    expect(await who({ headers: { cookie } })).toEqual({ user: null });
  });

  it("treats a request with no session as a guest", async () => {
    expect(await who({ headers: {} })).toEqual({ user: null });
  });
});
