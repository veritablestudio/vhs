// @veritable/vhs: everything the browser side of an app imports.
export {
  createApp,
  useSeo,
  type CreateAppInput,
  type RenderMode,
  type SetupInput,
  type UseSeoInput,
} from "../../tapes/web/typescript/index.ts";
export {
  createApi,
  resultFromCall,
} from "../../tapes/server/typescript/api.ts";
export {
  failure,
  success,
  type AppError,
  type AppErrorCategory,
  type Failure,
  type Result,
  type Success,
} from "../../tapes/result/typescript/index.ts";
