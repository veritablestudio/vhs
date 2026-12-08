type AppErrorCategory =
  | "badRequest"
  | "unauthorized"
  | "paymentRequired"
  | "forbidden"
  | "notFound"
  | "conflict"
  | "rateLimited"
  | "internal"
  | "unavailable";

type AppError = {
  category: AppErrorCategory;
  code: string;
  message: string;
};

type AppErrorCategoryInfo = {
  status: number;
  defaultMessage: string;
};

const APP_ERROR_CATEGORIES: Record<AppErrorCategory, AppErrorCategoryInfo> = {
  badRequest: { status: 400, defaultMessage: "Invalid request." },
  unauthorized: { status: 401, defaultMessage: "Please sign in." },
  paymentRequired: { status: 402, defaultMessage: "Upgrade required." },
  forbidden: { status: 403, defaultMessage: "Access denied." },
  notFound: { status: 404, defaultMessage: "Not found." },
  conflict: { status: 409, defaultMessage: "Already exists." },
  rateLimited: { status: 429, defaultMessage: "Too many requests." },
  internal: { status: 500, defaultMessage: "Something went wrong." },
  unavailable: { status: 503, defaultMessage: "Try again soon." },
};

type Success<Value> = {
  ok: true;
  value: Value;
};

type Failure = {
  ok: false;
  error: AppError;
};

type Result<Value> = Success<Value> | Failure;

type SuccessInput<Value> = {
  value: Value;
};

function success<Value>(input: SuccessInput<Value>): Success<Value> {
  return {
    ok: true,
    value: input.value,
  };
}

type FailureInput = {
  category: AppErrorCategory;
  code?: string;
  message?: string;
};

function failure(input: FailureInput): Failure {
  if (!Object.hasOwn(APP_ERROR_CATEGORIES, input.category)) {
    throw new Error(`Unknown error category: ${input.category}`);
  }
  return {
    ok: false,
    error: {
      category: input.category,
      code: input.code ?? input.category,
      message:
        input.message ?? APP_ERROR_CATEGORIES[input.category].defaultMessage,
    },
  };
}

export {
  success,
  failure,
  APP_ERROR_CATEGORIES,
  type Success,
  type Failure,
  type Result,
  type AppErrorCategory,
  type AppErrorCategoryInfo,
  type AppError,
};
