// The app's context, as the server built it: GET /api/context. Like
// loadContext in typescript/vue. The app declares Context in context.swift.
import VHSClient
import VHSResult

extension API {
  // Who is asking, in which world, decoded into the app's own Context.
  public func context<AppContext: Decodable>(
    as type: AppContext.Type = AppContext.self
  ) async -> Result<AppContext, AppError> {
    await request(method: "GET", path: "/api/context", as: type)
  }
}
