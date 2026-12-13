import { Hono } from "hono";
import { describe, expect, it, vi } from "vite-plus/test";
import { success } from "../result/index.ts";
import type { Email, EmailBinding } from "./email.ts";
import type { Resources } from "./resources.ts";
import { createServer, jsonFromResult } from "./server.ts";

// A route that sends a sign-in code, the way an app's service would.
const api = new Hono<{ Variables: { resources: Resources } }>().post(
  "/code",
  async (c) => {
    await c.var.resources.email.send({
      to: "jon@superbia.example",
      subject: "Your code",
      text: "Your code is 309090.",
    });
    return jsonFromResult({ c, result: success({ value: "sent" }) });
  },
);

const SENDER = { email: "hello@superbia.example", name: "Superbia" };

// Cloudflare's binding stand-in: keeps each email instead of sending it.
type FakeBinding = { binding: EmailBinding; sent: Array<Email> };
function fakeBinding(): FakeBinding {
  const sent: Array<Email> = [];
  const binding = {
    send: (email: Email): Promise<{ messageId: string }> => {
      sent.push(email);
      return Promise.resolve({ messageId: "1" });
    },
  };
  return { binding, sent };
}

describe("resources.email", () => {
  it("sends through the EMAIL binding, from the server's sender", async () => {
    const app = createServer({
      routes: [{ path: "", route: api }],
      email: { from: SENDER },
    });
    const fake = fakeBinding();
    const response = await app.request(
      "/api/code",
      { method: "POST" },
      { EMAIL: fake.binding },
    );
    expect(response.status).toBe(200);
    expect(fake.sent).toEqual([
      {
        from: SENDER,
        to: "jon@superbia.example",
        subject: "Your code",
        text: "Your code is 309090.",
      },
    ]);
  });

  it("says how to add the binding when the Worker has none", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createServer({
      routes: [{ path: "", route: api }],
      email: { from: SENDER },
    });
    const response = await app.request("/api/code", { method: "POST" });
    expect(response.status).toBe(500);
    expect(String(log.mock.calls[0]?.[1])).toContain(
      "add EMAIL: bindings.sendEmail()",
    );
    log.mockRestore();
  });

  it("says how to name a sender when createServer has none", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createServer({ routes: [{ path: "", route: api }] });
    const response = await app.request(
      "/api/code",
      { method: "POST" },
      { EMAIL: fakeBinding().binding },
    );
    expect(response.status).toBe(500);
    expect(String(log.mock.calls[0]?.[1])).toContain(
      "createServer({ email: { from:",
    );
    log.mockRestore();
  });
});
