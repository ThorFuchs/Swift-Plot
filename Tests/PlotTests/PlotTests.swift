// SPDX-License-Identifier: Apache-2.0
import CoreGraphics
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

@Test func drawsTheNotebookLook() async throws {
    let source = try #require(examples.first { $0.name == "scatter.plot.json" }?.source)
    let renderer = PlotRenderer()
    var options = PlotOptions()
    let exact = try renderer.svg(source, options: options)
    options.look = .notebook
    let drawn = try renderer.svg(source, options: options)
    #expect(drawn.svg.contains(#"font-family="\#(WebNotebook.fontFamily), sans-serif""#))
    #expect(drawn.svg.contains(">Adelie</text>") && XMLParser(data: Data(drawn.svg.utf8)).parse())
    #expect(try renderer.svg(source, options: options) == drawn, "deterministic")
    #expect(try renderer.svg(source) == exact && !exact.svg.contains(WebNotebook.fontFamily))

    let plain = DiagramRequest(language: .observablePlot, source: source)
    var styled = plain
    styled.style = DiagramStyle()
    styled.style?.look = .notebook
    #expect(PlotDiagramEngine.options(for: styled).look == .notebook && PlotDiagramEngine.options(for: plain).look == .normal)
    let artwork = try PlotDiagramEngine.artwork(for: styled).get()
    #expect(artwork.svg == drawn.svg && artwork.pdf.starts(with: Array("%PDF".utf8)))
}

/// The issue's chart: a dark background, light text and a legend above the plot.
private func styledChart(_ style: String) -> String {
    #"""
    {"width": 380, "height": 262, \#(style)
     "color": {"domain": ["Partner", "Direkt"], "range": ["#ACD2BD", "#B5D2F0"], "legend": true},
     "marks": [{"mark": "barY", "data": [{"segment": "Partner", "value": 75}, {"segment": "Direkt", "value": 125}],
                "options": {"x": "segment", "y": "value", "fill": "segment"}}]}
    """#
}

@Test func backgroundFillsSVGAndPDFWithALegend() throws {
    let source = styledChart(##""style": {"background": "#222D36", "color": "#F0F2EF"},"##)
    let artwork = try PlotDiagramEngine.artwork(for: DiagramRequest(language: .observablePlot, source: source)).get()
    #expect(artwork.svg?.contains(##"<rect width="380" height="300" fill="#222D36"/>"##) == true)
    // The corners lie beside the legend and below the axis; the third point lies in the plot area, above the shorter bar.
    for (x, y) in [(377, 3), (3, 297), (270, 88)] {
        let pixel = try pdfPixel(artwork, x: x, y: y)
        #expect(zip(pixel, [0x22, 0x2D, 0x36, 0xFF]).allSatisfy { abs(Int($0) - $1) <= 3 }, "\(x), \(y): \(pixel)")
    }
}

@Test func drawingsWithoutABackgroundStayTransparent() throws {
    let request = DiagramRequest(language: .observablePlot, source: styledChart(""))
    let artwork = try PlotDiagramEngine.artwork(for: request).get()
    #expect(try pdfPixel(artwork, x: 377, y: 3)[3] == 0)
}

/// The RGBA value of the point (`x`, `y`), from the top left, of the artwork's PDF page on a clear bitmap.
private func pdfPixel(_ artwork: DiagramArtwork, x: Int, y: Int) throws -> [UInt8] {
    let provider = try #require(CGDataProvider(data: artwork.pdf as CFData))
    let page = try #require(CGPDFDocument(provider)?.page(at: 1))
    let width = Int(artwork.width), height = Int(artwork.height)
    let space = try #require(CGColorSpace(name: CGColorSpace.sRGB))
    let context = try #require(CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                         space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
    context.drawPDFPage(page)
    let bytes = try #require(context.data).assumingMemoryBound(to: UInt8.self)
    return (0..<4).map { bytes[(y * width + x) * 4 + $0] }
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
