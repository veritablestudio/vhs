import Foundation
import Testing
@testable import VHS

private struct Song: Codable, Equatable {
  let slug: String
  let title: String
}

private func json(_ text: String) -> Data {
  Data(text.utf8)
}

@Test func aSuccessCarriesItsValue() {
  let result = resultFromJSON(
    data: json(#"{"ok":true,"value":{"slug":"sunday","title":"Sunday"}}"#),
    as: Song.self
  )
  #expect(result == .success(Song(slug: "sunday", title: "Sunday")))
}

@Test func aFailureCarriesItsError() {
  let result = resultFromJSON(
    data: json(#"{"ok":false,"error":{"category":"notFound","code":"noSuchSong","message":"No such song."}}"#),
    as: Song.self
  )
  #expect(result == .failure(AppError(category: .notFound, code: "noSuchSong", message: "No such song.")))
}

@Test func textThatIsNotJSONIsUnavailable() {
  let result = resultFromJSON(data: json("<html>Bad gateway</html>"), as: Song.self)
  #expect(result == .failure(AppError(category: .unavailable, code: "invalidResponse")))
}

@Test func JSONOfTheWrongShapeIsInternal() {
  let shapes = [
    #"{"value":1}"#,
    #"{"ok":false,"error":{"category":"lost","code":"x","message":"x"}}"#,
    #"{"ok":true,"value":{"slug":"sunday"}}"#,
  ]
  for shape in shapes {
    let result = resultFromJSON(data: json(shape), as: Song.self)
    #expect(result == .failure(AppError(category: .internal, code: "invalidResponse")))
  }
}

@Test func aSuccessWithNoValueIsEmpty() {
  #expect(resultFromJSON(data: json(#"{"ok":true}"#), as: Empty.self) == .success(Empty()))
}

@Test func anErrorDefaultsFromItsCategory() {
  let error = AppError(category: .rateLimited)
  #expect(error.code == "rateLimited")
  #expect(error.message == "Too many requests.")
  #expect(error.category.status == 429)
  #expect(error.category.retryable)
}
