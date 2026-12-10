import { HTTPException } from "hono/http-exception";

// One problem a schema found: where, and what.
type Issue = {
  message: string;
  path?: ReadonlyArray<PropertyKey | { key: PropertyKey }>;
};

// What a Standard Schema validator (sValidator) hands its hook.
type ValidationResult = {
  success: boolean;
  error?: ReadonlyArray<Issue>;
};

// An issue as one readable phrase: "title: Too small".
type IssueTextInput = { issue: Issue };
function issueText(input: IssueTextInput): string {
  if (input.issue.path === undefined || input.issue.path.length === 0) {
    return input.issue.message;
  }
  const where = input.issue.path.map((part): string => {
    if (typeof part === "object") {
      return String(part.key);
    }
    return String(part);
  });
  return `${where.join(".")}: ${input.issue.message}`;
}

// sValidator's third argument: a request that fails its schema is answered
// as a badRequest Result, like every other error.
function badRequestOnInvalid(result: ValidationResult): void {
  if (result.success) {
    return;
  }
  let issues: ReadonlyArray<Issue> = [];
  if (result.error !== undefined) {
    issues = result.error;
  }
  const message = issues
    .map((issue: Issue): string => {
      return issueText({ issue });
    })
    .join("; ");
  throw new HTTPException(400, { message });
}

export { badRequestOnInvalid };
