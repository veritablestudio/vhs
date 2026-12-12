// swift-tools-version: 6.0
// Superbia's Swift: every .swift file in src/ as one module, on VHS's runtime.
// Having this file is what makes VHS write the Swift clients.
import Foundation
import PackageDescription

// The .swift files in src/, so Swift skips the .ts and .vue beside them.
let src = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("src")
let swiftFiles = (FileManager.default.subpaths(atPath: src.path) ?? [])
  .filter { $0.hasSuffix(".swift") }
  .sorted()

let package = Package(
  name: "Superbia",
  platforms: [.iOS(.v17), .macOS(.v14)],
  dependencies: [.package(path: "../..")],
  targets: [
    .target(
      name: "Superbia",
      dependencies: [.product(name: "VHS", package: "vhs")],
      path: "src",
      sources: swiftFiles
    )
  ]
)
