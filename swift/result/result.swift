// What every VHS call answers: a value, or an AppError. The same nine
// categories as typescript/result, so web and iOS show the same errors.
import Foundation

public enum AppErrorCategory: String, Codable, CaseIterable, Sendable {
  case badRequest
  case unauthorized
  case paymentRequired
  case forbidden
  case notFound
  case conflict
  case rateLimited
  case `internal`
  case unavailable

  // The HTTP status the API answers with.
  public var status: Int {
    switch self {
    case .badRequest: 400
    case .unauthorized: 401
    case .paymentRequired: 402
    case .forbidden: 403
    case .notFound: 404
    case .conflict: 409
    case .rateLimited: 429
    case .internal: 500
    case .unavailable: 503
    }
  }

  // What to show when the error has no message of its own.
  public var defaultMessage: String {
    switch self {
    case .badRequest: "Invalid request."
    case .unauthorized: "Please sign in."
    case .paymentRequired: "Upgrade required."
    case .forbidden: "Access denied."
    case .notFound: "Not found."
    case .conflict: "Already exists."
    case .rateLimited: "Too many requests."
    case .internal: "Something went wrong."
    case .unavailable: "Try again soon."
    }
  }

  // Whether trying the same call again later can work.
  public var retryable: Bool {
    switch self {
    case .badRequest: false
    case .unauthorized: false
    case .paymentRequired: false
    case .forbidden: false
    case .notFound: false
    case .conflict: false
    case .rateLimited: true
    case .internal: false
    case .unavailable: true
    }
  }
}

public struct AppError: Error, Codable, Equatable, Sendable {
  public let category: AppErrorCategory
  public let code: String
  public let message: String

  // Like failure() in TypeScript: code and message default from the category.
  public init(category: AppErrorCategory, code: String? = nil, message: String? = nil) {
    self.category = category
    self.code = code ?? category.rawValue
    self.message = message ?? category.defaultMessage
  }
}

// The value of a success that carries none, like a delete's.
public struct Empty: Codable, Equatable, Sendable {
  public init() {}
}

private struct Head: Decodable {
  let ok: Bool
}

private struct SuccessBody<Value: Decodable>: Decodable {
  let value: Value
}

private struct FailureBody: Decodable {
  let error: AppError
}

// An API answer's JSON as a Result. Like resultFromResponse in TypeScript:
// text that isn't JSON is unavailable, JSON of the wrong shape is internal.
public func resultFromJSON<Value: Decodable>(
  data: Data,
  as type: Value.Type = Value.self
) -> Result<Value, AppError> {
  guard (try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])) != nil else {
    return .failure(AppError(category: .unavailable, code: "invalidResponse"))
  }
  let decoder = JSONDecoder()
  guard let head = try? decoder.decode(Head.self, from: data) else {
    return .failure(AppError(category: .internal, code: "invalidResponse"))
  }
  if !head.ok {
    guard let body = try? decoder.decode(FailureBody.self, from: data) else {
      return .failure(AppError(category: .internal, code: "invalidResponse"))
    }
    return .failure(body.error)
  }
  if let empty = Empty() as? Value {
    return .success(empty)
  }
  guard let body = try? decoder.decode(SuccessBody<Value>.self, from: data) else {
    return .failure(AppError(category: .internal, code: "invalidResponse"))
  }
  return .success(body.value)
}
