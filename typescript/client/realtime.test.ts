import { describe, expect, it } from "vite-plus/test";
import { channelsFromText, isChannel } from "./realtime.ts";

describe("channelsFromText", () => {
  it("reads the channels of a message of the asked type", () => {
    const text = JSON.stringify({ type: "poked", channels: ["song", 7] });
    expect(channelsFromText({ text, type: "poked" })).toEqual(["song"]);
  });

  it("is undefined for another type, or text that isn't a message", () => {
    const listen = JSON.stringify({ type: "listen", channels: ["song"] });
    expect(channelsFromText({ text: listen, type: "poked" })).toBeUndefined();
    expect(channelsFromText({ text: "pong", type: "poked" })).toBeUndefined();
    expect(channelsFromText({ text: "null", type: "poked" })).toBeUndefined();
  });
});

describe("isChannel", () => {
  it("takes names a header can carry", () => {
    expect(isChannel({ name: "song/30-90" })).toBe(true);
    expect(isChannel({ name: "song/30 90" })).toBe(false);
    expect(isChannel({ name: "song/" })).toBe(false);
  });
});
