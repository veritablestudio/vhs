import { describe, expect, it } from "vite-plus/test";
import {
  contextChannelForUser,
  personNameFromContext,
  realtimeObjectsFromExports,
  userIdFromContext,
  userIdFromPerson,
} from "./objects.ts";

describe("userIdFromContext", () => {
  it("reads context.user.id", () => {
    expect(userIdFromContext({ context: { user: { id: "jon" } } })).toBe("jon");
  });

  it("is null for a guest or a context without a user", () => {
    expect(userIdFromContext({ context: { user: null } })).toBeNull();
    expect(userIdFromContext({ context: {} })).toBeNull();
    expect(userIdFromContext({ context: undefined })).toBeNull();
    expect(userIdFromContext({ context: { user: { id: 7 } } })).toBeNull();
  });
});

describe("person names", () => {
  it("names a user's object after their id, and reads it back", () => {
    const name = personNameFromContext({ context: { user: { id: "jon" } } });
    expect(name).toBe("user:jon");
    expect(userIdFromPerson({ person: name })).toBe("jon");
  });

  it("gives each guest connection its own object", () => {
    const first = personNameFromContext({ context: { user: null } });
    const second = personNameFromContext({ context: { user: null } });
    expect(first).toMatch(/^guest:/);
    expect(first).not.toBe(second);
    expect(userIdFromPerson({ person: first })).toBeNull();
  });
});

describe("contextChannelForUser", () => {
  it("is context/<id> for a user and none for a guest", () => {
    expect(contextChannelForUser({ userId: "jon" })).toBe("context/jon");
    expect(contextChannelForUser({ userId: null })).toBeUndefined();
  });
});

describe("realtimeObjectsFromExports", () => {
  it("finds both objects by name", () => {
    const asked: Array<string> = [];
    const namespace = {
      getByName: (name: string): string => {
        asked.push(name);
        return name;
      },
    };
    const objects = realtimeObjectsFromExports({
      exports: { VhsChannel: namespace, VhsPerson: namespace },
    });
    objects?.channel({ name: "song" });
    objects?.person({ name: "user:jon" });
    expect(asked).toEqual(["song", "user:jon"]);
  });

  it("is undefined when the app doesn't export them", () => {
    expect(realtimeObjectsFromExports({ exports: {} })).toBeUndefined();
    expect(realtimeObjectsFromExports({ exports: undefined })).toBeUndefined();
  });
});
