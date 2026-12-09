// swift-tools-version: 6.0
// VHS for Swift: the same result, client and context as typescript/, one
// folder per library. Apple's package manager only reads this file at the root.
import PackageDescription

let package = Package(
  name: "vhs",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [
    .library(name: "VHS", targets: ["VHSResult", "VHSClient", "VHSContext"])
  ],
  targets: [
    .target(name: "VHSResult", path: "swift/result", exclude: ["test"]),
    .target(name: "VHSClient", dependencies: ["VHSResult"], path: "swift/client", exclude: ["test"]),
    .target(name: "VHSContext", dependencies: ["VHSClient", "VHSResult"], path: "swift/context", exclude: ["test"]),
    .testTarget(name: "VHSResultTests", dependencies: ["VHSResult"], path: "swift/result/test"),
    .testTarget(name: "VHSClientTests", dependencies: ["VHSClient", "VHSResult"], path: "swift/client/test"),
    .testTarget(
      name: "VHSContextTests",
      dependencies: ["VHSContext", "VHSClient", "VHSResult"],
      path: "swift/context/test"
    ),
  ]
)
