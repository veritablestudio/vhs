// swift-tools-version: 6.0
// VHS for Swift: one module, VHS, with the same ideas as typescript/, one
// folder each. Apple's package manager only reads this file at the root.
import PackageDescription

let package = Package(
  name: "vhs",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [
    .library(name: "VHS", targets: ["VHS"])
  ],
  targets: [
    .target(
      name: "VHS",
      path: "swift",
      exclude: ["result/test", "client/test"],
      sources: ["result", "client"]
    ),
    .testTarget(
      name: "VHSTests",
      dependencies: ["VHS"],
      path: "swift",
      sources: ["result/test", "client/test"]
    ),
  ]
)
