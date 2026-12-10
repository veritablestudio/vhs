// @veritable/vhs: what runs anywhere. Result and AppError, and the client
// every generated song.client.ts is built on.
export {
  APP_ERROR_CATEGORIES,
  failure,
  responseFromResult,
  resultFromResponse,
  success,
  type AppError,
  type AppErrorCategory,
  type AppErrorCategoryInfo,
  type Failure,
  type Result,
  type Success,
} from "./result/index.ts";
export {
  configure,
  request,
  requestContext,
  segment,
  type RequestInput,
} from "./client/index.ts";
