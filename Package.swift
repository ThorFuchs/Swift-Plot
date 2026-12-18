// swift-tools-version: 6.4
// SPDX-License-Identifier: Apache-2.0
import PackageDescription

// Swift-Plot is the Observable-Plot-style chart engine (D3 in JavaScriptCore, vector output through Swift-VectorKit).
// Like every engine it sits above Swift-DiagramKit:
//
//   Swift-Fonts → Swift-Typography ─┐
//                 Swift-Color ──────┴→ Swift-DesignTokens → Swift-DiagramKit → engines → Swift-Diagrams
let package = Package(
    name: "Swift-Plot",
    platforms: [.macOS(.v15), .iOS(.v18)],
    products: [
        .library(name: "Plot", targets: ["Plot"]),
    ],
    dependencies: [
        .package(url: "https://github.com/ThorFuchs/Swift-DiagramKit.git", from: "0.1.0"),
    ],
    targets: [
        .target(name: "Plot", dependencies: [
            .product(name: "DiagramKitWeb", package: "Swift-DiagramKit"),
            .product(name: "DiagramKitVector", package: "Swift-DiagramKit"),
        ]),
        .testTarget(name: "PlotTests", dependencies: ["Plot"]),
    ],
    swiftLanguageModes: [.v6]
)
