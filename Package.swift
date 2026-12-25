// swift-tools-version: 6.4
// SPDX-License-Identifier: Apache-2.0
import PackageDescription

// Swift-Plot is the Observable Plot engine: Plot and D3 in JavaScriptCore on Swift-DiagramKit's shared DOM,
// vector PDF through Swift-VectorKit. The bundled JavaScript is built from Engine/ (see Engine/build.mjs).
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
        // TODO: the first Swift-DiagramKit release with WebNotebook, before this is merged.
        .package(url: "https://github.com/ThorFuchs/Swift-DiagramKit.git", branch: "claude/project-thread-skdj3g"),
        .package(url: "https://github.com/ThorFuchs/Swift-VectorKit.git", from: "0.1.0"),
    ],
    targets: [
        .target(name: "Plot", dependencies: [
            .product(name: "DiagramKitWeb", package: "Swift-DiagramKit"),
            .product(name: "VectorKit", package: "Swift-VectorKit"),
        ], resources: [.copy("Resources/plot-engine.js")]),
        .testTarget(name: "PlotTests", dependencies: ["Plot"]),
    ],
    swiftLanguageModes: [.v6]
)
