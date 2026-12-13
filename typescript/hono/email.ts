// The binding every VHS app names its email: env.EMAIL.
const EMAIL_BINDING = "EMAIL";

// One email: who it's from, who it's to, and what it says.
type Email = {
  from: EmailSender;
  to: string;
  subject: string;
  text: string;
};

// Who emails come from: "hello@superbia.example", shown as "Superbia".
type EmailSender = { email: string; name: string };

// Cloudflare's send_email binding, as the API Worker sees it. Locally,
// Cloudflare's dev runtime prints each email instead of sending it.
type EmailBinding = {
  send: (email: Email) => Promise<{ messageId: string }>;
};

// What a service sends one plain-text email with.
type SendInput = {
  to: string;
  subject: string;
  text: string;
};

// resources.email: sends from the address createServer was given.
type EmailResource = {
  send: (input: SendInput) => Promise<void>;
};

// The EMAIL binding, when the Worker has one.
type EmailBindingFromEnvInput = { env: unknown };
function emailBindingFromEnv(
  input: EmailBindingFromEnvInput,
): EmailBinding | undefined {
  if (typeof input.env !== "object" || input.env === null) {
    return undefined;
  }
  const binding = (input.env as Record<string, unknown>)[EMAIL_BINDING];
  if (typeof binding !== "object" || binding === null) {
    return undefined;
  }
  if (!("send" in binding)) {
    return undefined;
  }
  return binding as EmailBinding;
}

// The email resource for one request. A missing binding or sender only
// matters once something sends, so it's checked then, with how to fix it.
type EmailForRequestInput = {
  env: unknown;
  from: EmailSender | undefined;
};
function emailForRequest(input: EmailForRequestInput): EmailResource {
  const binding = emailBindingFromEnv({ env: input.env });
  async function send(details: SendInput): Promise<void> {
    if (binding === undefined) {
      throw new Error(
        "Sending email needs the EMAIL binding: add EMAIL: bindings.sendEmail() to the API Worker in cloudflare.config.ts.",
      );
    }
    if (input.from === undefined) {
      throw new Error(
        'Sending email needs a sender: pass createServer({ email: { from: { email: "hello@superbia.example", name: "Superbia" } } }).',
      );
    }
    await binding.send({
      from: input.from,
      to: details.to,
      subject: details.subject,
      text: details.text,
    });
  }
  return { send };
}

export {
  emailForRequest,
  type Email,
  type EmailBinding,
  type EmailResource,
  type EmailSender,
};
