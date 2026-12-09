import Foundation
import Testing
import VHSClient
import VHSContext
import VHSResult

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

private struct User: Codable, Equatable {
  let id: String
}

private struct Context: Codable, Equatable {
  let user: User?
}

// Answers GET /api/context as a guest's.
final class GuestNetwork: URLProtocol {
  nonisolated(unsafe) static var lastPath: String? = nil

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

  override func startLoading() {
    Self.lastPath = request.url?.path
    let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: Data(#"{"ok":true,"value":{"user":null}}"#.utf8))
    client?.urlProtocolDidFinishLoading(self)
  }

  override func stopLoading() {}
}

@Test func theContextComesFromTheAPI() async {
  let configuration = URLSessionConfiguration.ephemeral
  configuration.protocolClasses = [GuestNetwork.self]
  let api = API()
  api.configure(baseURL: URL(string: "https://superbia.example")!, session: URLSession(configuration: configuration))

  let result = await api.context(as: Context.self)
  #expect(result == .success(Context(user: nil)))
  #expect(GuestNetwork.lastPath == "/api/context")
}
