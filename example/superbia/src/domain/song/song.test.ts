import { testServer, type TestServer } from "@veritable/vhs/hono/test";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import server from "../../app/api.worker.ts";
import { songTable } from "./song.sql.ts";

// Each test file gets its own copy of the migrated database, empty, and adds
// the rows it needs: two songs, written in the reverse of setlist order.
let api: TestServer;
beforeAll(async (): Promise<void> => {
  api = await testServer({ server });
  await api.db.insert(songTable).values([
    {
      slug: "sunday",
      title: "Sunday",
      lyric: "The diner on a Sunday morning.",
      position: 2,
    },
    {
      slug: "30-90",
      title: "30/90",
      lyric: "Thirty, ninety. Tick, tick.",
      position: 1,
    },
  ]);
});
afterAll(async (): Promise<void> => {
  await api.close();
});

// A POST to /api/song with this body.
type CreateInput = { body: unknown };
async function create(input: CreateInput): Promise<Response> {
  return await api.request({
    path: "/api/song",
    init: {
      method: "POST",
      body: JSON.stringify(input.body),
      headers: { "content-type": "application/json" },
    },
  });
}

describe("the song API", () => {
  it("lists the setlist in order", async () => {
    const response = await api.request({ path: "/api/song" });
    const body = (await response.json()) as {
      ok: true;
      value: Array<{ slug: string }>;
    };
    expect(
      body.value.map((song: { slug: string }): string => {
        return song.slug;
      }),
    ).toEqual(["30-90", "sunday"]);
  });

  it("reads one song, or answers notFound", async () => {
    const found = await api.request({ path: "/api/song/sunday" });
    expect(await found.json()).toEqual({
      ok: true,
      value: {
        slug: "sunday",
        title: "Sunday",
        lyric: "The diner on a Sunday morning.",
      },
    });
    const missing = await api.request({ path: "/api/song/rent" });
    expect(missing.status).toBe(404);
  });

  it("adds a song at the end, and names the channel it changed", async () => {
    const response = await create({
      body: { title: "Come to Your Senses", lyric: "Sing, sing." },
    });
    expect(response.headers.get("vhs-channels")).toBe("song");
    expect(await response.json()).toEqual({
      ok: true,
      value: {
        slug: "come-to-your-senses",
        title: "Come to Your Senses",
        lyric: "Sing, sing.",
      },
    });
    const again = await create({
      body: { title: "Come to your senses", lyric: "Twice." },
    });
    expect(again.status).toBe(409);
  });

  it("answers a body that fails the schema with a badRequest Result", async () => {
    const response = await create({ body: { title: "", lyric: "No title." } });
    expect(response.status).toBe(400);
    const body = (await response.json()) as {
      ok: false;
      error: { category: string; message: string };
    };
    expect(body.error.category).toBe("badRequest");
    expect(body.error.message).toContain("title");
  });
});
