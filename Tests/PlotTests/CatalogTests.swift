// SPDX-License-Identifier: Apache-2.0
import Foundation
import Testing
@testable import Plot

/// The example catalogue in `Examples/Catalog`: its manifest is complete and every example becomes artwork.
enum Catalog {
    struct Manifest: Decodable {
        let schemaVersion: Int
        let engine: String
        let tiers: [String]
        let types: [ChartType]
    }

    struct ChartType: Decodable {
        let id: String
        let title: String
        let symbol: String
        let summary: String
        let examples: [Example]
    }

    struct Example: Decodable {
        let file: String
        /// `nil` for a variation.
        let tier: String?
        let title: String
        let summary: String
        let features: [String]
        let darkSafe: Bool
        let size: [Double]?
    }

    static let root = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().appending(path: "Examples/Catalog")

    static func manifest() throws -> Manifest {
        try JSONDecoder().decode(Manifest.self, from: Data(contentsOf: root.appending(path: "catalog.json")))
    }

    static var examples: [Example] { (try? manifest().types.flatMap(\.examples)) ?? [] }
}

@Test func catalogueManifestIsComplete() throws {
    let manifest = try Catalog.manifest()
    #expect(manifest.schemaVersion == 1 && manifest.engine == "plot")
    var listed = Set<String>()
    for type in manifest.types {
        #expect(!type.title.isEmpty && !type.symbol.isEmpty && !type.summary.isEmpty, "\(type.id)")
        #expect(type.examples.prefix(3).map(\.tier) == manifest.tiers.map(Optional.some), "\(type.id) starts with one example per tier")
        #expect(type.examples.dropFirst(3).allSatisfy { $0.tier == nil }, "\(type.id) ends with variations")
        for example in type.examples {
            #expect(example.file.hasPrefix("\(type.id)/\(example.tier ?? "variation")-"), "\(example.file)")
            #expect(!example.title.isEmpty && !example.summary.isEmpty, "\(example.file)")
            #expect((2...6).contains(example.features.count), "\(example.file)")
            #expect(listed.insert(example.file).inserted, "\(example.file) is listed once")
        }
    }
    let files = try #require(FileManager.default.enumerator(atPath: Catalog.root.path))
    #expect(Set(files.compactMap { $0 as? String }.filter { $0.hasSuffix(".plot.json") }) == listed)
}

@Test(arguments: Catalog.examples.map(\.file))
func catalogueExampleBecomesArtwork(_ file: String) throws {
    let source = try String(contentsOf: Catalog.root.appending(path: file), encoding: .utf8)
    let artwork = try PlotDiagramEngine.artwork(for: DiagramRequest(language: .observablePlot, source: source)).get()
    #expect(artwork.pdf.starts(with: Array("%PDF".utf8)))
    #expect(artwork.width > 0 && artwork.height > 0)
}
