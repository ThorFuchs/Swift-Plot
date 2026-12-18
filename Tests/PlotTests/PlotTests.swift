// SPDX-License-Identifier: Apache-2.0
import Foundation
import Testing
@testable import Plot

/// The specifications in Examples/.
let examples: [(name: String, source: String)] = {
    let directory = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent().appending(path: "Examples")
    let files = (try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? []
    return files.filter { $0.hasSuffix(".plot.json") }.sorted().compactMap { name in
        (try? String(contentsOf: directory.appending(path: name), encoding: .utf8)).map { (name, $0) }
    }
}()

@Test func bundlesThePinnedPlot() throws {
    #expect(try PlotRenderer().bundledVersion() == Plot.plotVersion)
    #expect(Plot.engineVersion == "plot-\(Plot.plotVersion)+swift-plot.\(Plot.outputRevision)")
}

@Test func findsTheExamples() {
    #expect(examples.count >= 10)
}

@Test(arguments: examples.map(\.name))
func rendersExample(_ name: String) throws {
    let source = try #require(examples.first { $0.name == name }?.source)
    let renderer = PlotRenderer()
    let chart = try renderer.svg(source)
    #expect(chart.svg.hasPrefix("<svg xmlns=\"http://www.w3.org/2000/svg\""))
    #expect(chart.width > 0 && chart.height > 0)
    #expect(try renderer.svg(source) == chart, "deterministic")
    let artwork = try PlotDiagramEngine.artwork(for: DiagramRequest(language: .observablePlot, source: source)).get()
    #expect(artwork.pdf.starts(with: Array("%PDF".utf8)))
    #expect(artwork.width == chart.width && artwork.height == chart.height)
    #expect(artwork.engineVersion == Plot.engineVersion)
}

@Test func measuresLegendsWithCoreText() throws {
    let source = try #require(examples.first { $0.name == "scatter.plot.json" }?.source)
    let svg = try PlotRenderer().svg(source).svg
    #expect(svg.contains(">Bill size</text>"))
    #expect(svg.contains(">Adelie</text>"))
}

@Test func appliesAppearanceSizeAndIDPrefix() throws {
    let renderer = PlotRenderer()
    let source = #"{"marks": [{"mark": "dot", "data": [{"x": 1, "y": 2}], "options": {"x": "x", "y": "y", "clip": true}}]}"#
    let dark = try renderer.svg(source, options: PlotOptions(appearance: .dark, defaultSize: DiagramSize(width: 300, height: 200),
                                                              idPrefix: "chart-7"))
    #expect(dark.svg.contains(#"color="white""#))
    #expect(dark.svg.contains(#"id="chart-70""#) && dark.svg.contains("url(#chart-70)"))
    #expect(dark.width == 300 && dark.height == 200)
    #expect(try renderer.svg(source).svg.contains(#"color="black""#))
}

@Test func rejectsInvalidSpecifications() {
    let renderer = PlotRenderer()
    for (source, fragment) in [("{", "invalid JSON"), (#"{"marks": [{"mark": "eval"}]}"#, "unknown mark"),
                               (#"{"marks": [], "document": {}}"#, "document")] {
        let error = #expect(throws: DiagramError.self) { try renderer.svg(source) }
        guard case .parse(let diagnostic)? = error else {
            Issue.record("expected a parse error, got \(String(describing: error))")
            continue
        }
        #expect(diagnostic.message.contains(fragment))
    }
    #expect(throws: DiagramError.invalidOptions("invalid ID prefix \"1x\": use 1 to 64 ASCII letters, digits, - or _, starting with a letter")) {
        try renderer.svg(#"{"marks": []}"#, options: PlotOptions(idPrefix: "1x"))
    }
    #expect(throws: DiagramError.tooLong(limit: Plot.maximumSourceLength)) {
        try renderer.svg(String(repeating: " ", count: Plot.maximumSourceLength + 1))
    }
}

@Test func survivesInteractiveOptions() throws {
    // Tips and pointers need a browser; statically they draw nothing and don't fail.
    let source = #"{"marks": [{"mark": "dot", "data": [{"x": 1, "y": 2}], "options": {"x": "x", "y": "y", "tip": true}}]}"#
    #expect(try PlotRenderer().svg(source).width == 640)
}

@MainActor
@Test func registersAndCachesThroughDiagramKit() async throws {
    let registry = try DiagramRegistry([PlotDiagramEngine.registration])
    #expect(registry.language(forFence: "observable-plot") == .observablePlot)
    let request = DiagramRequest(language: .observablePlot, source: #"{"marks": [{"mark": "ruleY", "data": [0]}]}"#)
    #expect(registry.cached(request) == nil)
    let artwork = try await registry.render(request)
    #expect(registry.cached(request) == .success(artwork))
    let bad = DiagramRequest(language: .observablePlot, source: "[]")
    await #expect(throws: DiagramError.self) { try await registry.render(bad) }
    if case .failure(.parse)? = registry.cached(bad) {} else { Issue.record("parse failures are cached") }
}
