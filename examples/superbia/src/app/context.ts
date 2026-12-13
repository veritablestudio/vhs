import type { Resources } from "@veritable/vhs/hono";
import type { InferEnv, UnwrapConfig } from "cf/config";
import { HTTPException } from "hono/http-exception";
import type { api } from "../../cloudflare.config.ts";
import type { Auth } from "../domain/auth/auth.service.ts";

// Who is asking, in which world. Plain data: the server builds it for each
// request, and the browser holds the same thing from GET /api/context.
type User = {
  id: string;
  name: string;
  email: string;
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

// The API Worker's bindings, as cloudflare.config.ts declares them.
type Env = InferEnv<UnwrapConfig<typeof api>>;

// What a service can use: the database, email, the realtime channels, the
// app's Better Auth, and the bindings.
type AppResources = Resources<Env, Auth>;

// What every service function gets: what it can use, who's asking, and its
// own input, already checked at the door.
type ServiceInput<Input> = {
  resources: AppResources;
  context: Context;
  input: Input;
};

// Every route reads them as c.var.context and c.var.resources.
declare module "hono" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- only an interface can extend Hono's
  interface ContextVariableMap {
    context: Context;
    resources: AppResources;
  }
}

export {
  GUEST,
  isAdmin,
  isGuest,
  isSelf,
  requireUser,
  type AppResources,
  type Context,
  type Env,
  type ServiceInput,
  type User,
};
