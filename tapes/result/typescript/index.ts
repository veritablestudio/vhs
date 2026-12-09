// @veritable/vhs/result: Result, AppError, and Result over HTTP.
export {
  success,
  failure,
  APP_ERROR_CATEGORIES,
  type Success,
  type Failure,
  type Result,
  type AppError,
  type AppErrorCategoryInfo,
  type AppErrorCategory,
} from "./result.ts";
export { responseFromResult, resultFromResponse } from "./http.ts";
