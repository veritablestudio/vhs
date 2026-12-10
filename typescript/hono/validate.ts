import { HTTPException } from "hono/http-exception";

// One problem Zod found: where, and what.
type Issue = {
  message: string;
  path: ReadonlyArray<PropertyKey>;
};

// What zValidator hands its hook: success, or a ZodError with its issues.
type ValidationResult = {
  success: boolean;
  error?: { issues: ReadonlyArray<Issue> };
};

// An issue as one readable phrase: "title: Too small".
type IssueTextInput = { issue: Issue };
function issueText(input: IssueTextInput): string {
  if (input.issue.path.length === 0) {
    return input.issue.message;
  }
  return `${input.issue.path.map(String).join(".")}: ${input.issue.message}`;
}

// zValidator's third argument: a request that fails its schema is answered
// as a badRequest Result, like every other error.
function badRequestOnInvalid(result: ValidationResult): void {
  if (result.success) {
    return;
  }
  let issues: ReadonlyArray<Issue> = [];
  if (result.error !== undefined) {
    issues = result.error.issues;
  }
  const message = issues
    .map((issue: Issue): string => {
      return issueText({ issue });
    })
    .join("; ");
  throw new HTTPException(400, { message });
}

export { badRequestOnInvalid };
