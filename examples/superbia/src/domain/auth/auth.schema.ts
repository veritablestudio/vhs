import { z } from "zod";

// What asking for a sign-in code takes: the email it goes to.
const AuthCodeCreateInput = z.object({
  email: z.email().trim().toLowerCase(),
});
type AuthCodeCreateInput = z.infer<typeof AuthCodeCreateInput>;

// What signing in takes: the email, and the six digits sent to it.
const AuthSessionCreateInput = z.object({
  email: z.email().trim().toLowerCase(),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "The code is six digits."),
});
type AuthSessionCreateInput = z.infer<typeof AuthSessionCreateInput>;

export { AuthCodeCreateInput, AuthSessionCreateInput };
