// One HTTP request to the app's API, answered as a Result. Generated clients
// (song.client.swift) only say which route and what comes back; this does the rest.
import Foundation
import VHSResult

#if canImport(FoundationNetworking)
  import FoundationNetworking  // URLSession on Linux
#endif

public final class API: @unchecked Sendable {  // @unchecked: the lock guards its state
  // The one every generated client sends through.
  public static let shared = API()

  private let lock = NSLock()
  private var baseURL: URL?
  private var session = URLSession.shared

  public init() {}

  // Where the API Worker lives, like https://superbia.example. Call it once
  // as the app starts; session is for tests.
  public func configure(baseURL: URL, session: URLSession = .shared) {
    lock.withLock {
      self.baseURL = baseURL
      self.session = session
    }
  }

  // GET /api/song/sunday as a Result. Network errors are unavailable, like
  // request() in TypeScript; body is sent as JSON.
  public func request<Value: Decodable>(
    method: String,
    path: String,
    query: [URLQueryItem] = [],
    body: (any Encodable)? = nil,
    as type: Value.Type = Value.self
  ) async -> Result<Value, AppError> {
    let (baseURL, session) = lock.withLock { (self.baseURL, self.session) }
    guard let baseURL else {
      return .failure(
        AppError(
          category: .internal,
          code: "apiNotConfigured",
          message: "Call API.shared.configure(baseURL:) as the app starts."
        )
      )
    }
    guard let url = Self.url(baseURL: baseURL, path: path, query: query) else {
      return .failure(AppError(category: .badRequest, code: "invalidURL"))
    }

    var request = URLRequest(url: url)
    request.httpMethod = method
    request.setValue("application/json", forHTTPHeaderField: "accept")
    if let body {
      guard let data = try? JSONEncoder().encode(body) else {
        return .failure(AppError(category: .badRequest, code: "invalidBody"))
      }
      request.httpBody = data
      request.setValue("application/json", forHTTPHeaderField: "content-type")
    }

    let data: Data
    do {
      (data, _) = try await session.data(for: request)
    } catch {
      return .failure(AppError(category: .unavailable, code: "networkError"))
    }
    return resultFromJSON(data: data, as: type)
  }

  // A path part, escaped: "a b/c" is "a%20b%2Fc", so it stays one part.
  public static func segment(_ value: String) -> String {
    var allowed = CharacterSet.urlPathAllowed
    allowed.remove("/")
    return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
  }

  // The base URL with the path and query on the end.
  static func url(baseURL: URL, path: String, query: [URLQueryItem]) -> URL? {
    guard var parts = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
      return nil
    }
    var base = parts.percentEncodedPath
    while base.hasSuffix("/") {
      base.removeLast()
    }
    parts.percentEncodedPath = base + path
    if !query.isEmpty {
      parts.queryItems = query
    }
    return parts.url
  }
}
