import { failure, success, type Result } from "@veritable/vhs";
import { categoryForStatus, type CreateAuthInput } from "@veritable/vhs/hono";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { isAPIError } from "better-auth/api";
import { admin, bearer, emailOTP } from "better-auth/plugins";
import type { Env, ServiceInput } from "../../app/context.ts";
import type { AuthCodeCreateInput } from "./auth.schema.ts";
import {
  accountTable,
  sessionTable,
  userTable,
  verificationTable,
} from "./auth.sql.ts";

// The app's Better Auth, built by VHS once per request from the other
// resources: plain Better Auth config, plugins as its docs show them.
// VHS does rate limits, so Better Auth's own (in-memory, per isolate) is off.
// oxlint-disable-next-line typescript/explicit-function-return-type -- Better Auth's type comes from its plugins
function createAuth(input: CreateAuthInput<Env>) {
  const resources = input.resources;
  return betterAuth({
    baseURL: input.baseUrl,
    secret: resources.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(resources.db, {
      provider: "pg",
      schema: {
        user: userTable,
        session: sessionTable,
        account: accountTable,
        verification: verificationTable,
      },
    }),
    rateLimit: { enabled: false },
    plugins: [
      emailOTP({
        sendVerificationOTP: async ({ email, otp }): Promise<void> => {
          await resources.email.send({
            to: email,
            subject: `${otp} is your Superbia code`,
            text: `Your sign-in code is ${otp}. It works for 5 minutes.`,
          });
        },
      }),
      bearer(), // apps send the session as Authorization: Bearer
      admin(), // roles and bans: user.role is "admin" or "user"
    ],
  });
}
type Auth = ReturnType<typeof createAuth>;

// A Better Auth call as a Result: its errors (a wrong code, a banned user)
// become failures with its own code, like INVALID_OTP, so pages can say why.
type ResultFromAuthInput<Value> = { call: () => Promise<Value> };
async function resultFromAuth<Value>(
  input: ResultFromAuthInput<Value>,
): Promise<Result<Value>> {
  try {
    return success({ value: await input.call() });
  } catch (error) {
    if (!isAPIError(error)) {
      throw error; // not Better Auth saying no: a real failure, logged
    }
    return failure({
      category: categoryForStatus({ status: error.statusCode }),
      code: error.body?.code,
      message: error.body?.message,
    });
  }
}

// Sends a sign-in code to an email, at most 5 a minute per email, so no one
// can flood an inbox or run up the email bill.
async function sendCode({
  resources,
  input,
}: ServiceInput<AuthCodeCreateInput>): Promise<Result<undefined>> {
  const { success: allowed } = await resources.env.CODE_LIMIT.limit({
    key: input.email,
  });
  if (!allowed) {
    return failure({
      category: "rateLimited",
      code: "tooManyCodes",
      message: "Too many codes. Try again in a minute.",
    });
  }
  const sent = await resultFromAuth({
    call: async (): Promise<unknown> => {
      return await resources.auth.api.sendVerificationOTP({
        body: { email: input.email, type: "sign-in" },
      });
    },
  });
  if (!sent.ok) {
    return sent;
  }
  return success({ value: undefined });
}

export { createAuth, resultFromAuth, sendCode, type Auth };
