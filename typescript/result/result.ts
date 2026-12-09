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
  retryable: boolean;
};

const APP_ERROR_CATEGORIES: Record<AppErrorCategory, AppErrorCategoryInfo> = {
  badRequest: {
    status: 400,
    defaultMessage: "Invalid request.",
    retryable: false,
  },
  unauthorized: {
    status: 401,
    defaultMessage: "Please sign in.",
    retryable: false,
  },
  paymentRequired: {
    status: 402,
    defaultMessage: "Upgrade required.",
    retryable: false,
  },
  forbidden: {
    status: 403,
    defaultMessage: "Access denied.",
    retryable: false,
  },
  notFound: { status: 404, defaultMessage: "Not found.", retryable: false },
  conflict: {
    status: 409,
    defaultMessage: "Already exists.",
    retryable: false,
  },
  rateLimited: {
    status: 429,
    defaultMessage: "Too many requests.",
    retryable: true,
  },
  internal: {
    status: 500,
    defaultMessage: "Something went wrong.",
    retryable: false,
  },
  unavailable: {
    status: 503,
    defaultMessage: "Try again soon.",
    retryable: true,
  },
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
