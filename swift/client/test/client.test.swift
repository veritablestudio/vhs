import Foundation
import Testing
import VHSResult

@testable import VHSClient

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

// A fake network: answers every request with the text a test sets, and
// remembers the last request.
final class FakeNetwork: URLProtocol {
  nonisolated(unsafe) static var answer: String? = nil  // nil: the network is down
  nonisolated(unsafe) static var lastRequest: URLRequest? = nil

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

  override func startLoading() {
    Self.lastRequest = request
    guard let answer = Self.answer else {
      client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
      return
    }
    let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: Data(answer.utf8))
    client?.urlProtocolDidFinishLoading(self)
  }

  override func stopLoading() {}

  static func api() -> API {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [FakeNetwork.self]
    let api = API()
    api.configure(baseURL: URL(string: "https://superbia.example")!, session: URLSession(configuration: configuration))
    return api
  }
}

private struct Song: Codable, Equatable {
  let slug: String
}

@Suite(.serialized) struct Requests {
  @Test func aCallAnswersItsResult() async {
    FakeNetwork.answer = #"{"ok":true,"value":{"slug":"sunday"}}"#
    let result = await FakeNetwork.api().request(method: "GET", path: "/api/song/sunday", as: Song.self)
    #expect(result == .success(Song(slug: "sunday")))
    #expect(FakeNetwork.lastRequest?.url?.absoluteString == "https://superbia.example/api/song/sunday")
    #expect(FakeNetwork.lastRequest?.httpMethod == "GET")
  }

  @Test func queryGoesOnTheURL() async {
    FakeNetwork.answer = #"{"ok":true,"value":{"slug":"sunday"}}"#
    _ = await FakeNetwork.api().request(
      method: "GET",
      path: "/api/song",
      query: [URLQueryItem(name: "act", value: "2")],
      as: Song.self
    )
    #expect(FakeNetwork.lastRequest?.url?.absoluteString == "https://superbia.example/api/song?act=2")
  }

  @Test func aDownNetworkIsUnavailable() async {
    FakeNetwork.answer = nil
    let result = await FakeNetwork.api().request(method: "GET", path: "/api/song", as: Song.self)
    #expect(result == .failure(AppError(category: .unavailable, code: "networkError")))
  }
}

@Test func anUnconfiguredAPISaysSo() async {
  let result = await API().request(method: "GET", path: "/api/song", as: Song.self)
  guard case .failure(let error) = result else {
    Issue.record("expected a failure")
    return
  }
  #expect(error.code == "apiNotConfigured")
}

@Test func aSegmentStaysOnePart() {
  #expect(API.segment("a b/c") == "a%20b%2Fc")
  #expect(API.segment("sunday") == "sunday")
}

@Test func theBasePathIsKept() {
  let url = API.url(baseURL: URL(string: "https://superbia.example/v2/")!, path: "/api/song", query: [])
  #expect(url?.absoluteString == "https://superbia.example/v2/api/song")
}
