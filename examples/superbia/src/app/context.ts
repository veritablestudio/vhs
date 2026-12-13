import type { Resources } from "@veritable/vhs/hono";
import { HTTPException } from "hono/http-exception";

// Who is asking, in which world. Plain data: the server builds it for each
// request, and the browser holds the same thing from GET /api/context.
type User = {
  id: string;
  name: string;
  role: "admin" | "member";
};
type Context = { user: User | null };

// Before anyone logs in, and whenever they log out.
const GUEST: Context = { user: null };

// The role checks. Pages use them to show or hide; services use them to
// decide, and the service's answer is the one that counts.
type CheckInput = { context: Context };

function isGuest(input: CheckInput): boolean {
  return input.context.user === null;
}

function isAdmin(input: CheckInput): boolean {
  return input.context.user?.role === "admin";
}

type IsSelfInput = CheckInput & { userId: string };
function isSelf(input: IsSelfInput): boolean {
  return input.context.user?.id === input.userId;
}

// The logged-in user, or the call stops with a 401.
function requireUser(input: CheckInput): User {
  if (input.context.user === null) {
    throw new HTTPException(401, { message: "Log in first." });
  }
  return input.context.user;
}

// What every service function gets: what it can use (the database, email,
// the realtime channels), who's asking, and its own input, already checked
// at the door.
type ServiceInput<Input> = {
  resources: Resources;
  context: Context;
  input: Input;
};

// Every route reads them as c.var.context and c.var.resources.
declare module "hono" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- only an interface can extend Hono's
  interface ContextVariableMap {
    context: Context;
    resources: Resources;
  }
}

export {
  GUEST,
  isAdmin,
  isGuest,
  isSelf,
  requireUser,
  type Context,
  type ServiceInput,
  type User,
};
