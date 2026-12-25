// SPDX-License-Identifier: Apache-2.0
import DiagramKitWeb
import Foundation
import JavaScriptCore
import VectorKit

/// How a specification is drawn, besides the specification itself.
public struct PlotOptions: Hashable, Sendable {
    /// The background the chart is drawn for. Plot draws axes and text in
    /// `currentColor`, which is black for light and white for dark.
    public var appearance: DiagramAppearance
    /// The width and height used when the specification sets none. Nil uses
    /// Plot's defaults: 640 points wide, height from the marks.
    public var defaultSize: DiagramSize?
    /// A prefix for the IDs in the SVG (clip paths, patterns, gradients), so
    /// several charts can share one HTML page. Nil uses `plot-`.
    public var idPrefix: String?
    /// Whether lines and areas are exact or drawn as in a notebook.
    ///
    /// The notebook look draws wavering lines and hatched areas on the same
    /// layout, in the system's handwriting font, Noteworthy, where the
    /// specification sets no font. Areas stay plain where hatching would harm
    /// reading, such as under light text and in contours and maps.
    public var look: DiagramLook = .normal

    public init(appearance: DiagramAppearance = .light, defaultSize: DiagramSize? = nil, idPrefix: String? = nil) {
        self.appearance = appearance
        self.defaultSize = defaultSize
        self.idPrefix = idPrefix
    }

    /// Whether `prefix` can be an ``idPrefix``: 1 to 64 ASCII letters, digits,
    /// `-` or `_`, starting with a letter.
    public static func isValidIDPrefix(_ prefix: String) -> Bool {
        let bytes = Array(prefix.utf8)
        guard (1...64).contains(bytes.count), let first = bytes.first, isLetter(first) else { return false }
        return bytes.allSatisfy { isLetter($0) || (UInt8(ascii: "0")...UInt8(ascii: "9")).contains($0)
            || $0 == UInt8(ascii: "-") || $0 == UInt8(ascii: "_") }
    }

    private static func isLetter(_ byte: UInt8) -> Bool {
        (UInt8(ascii: "a")...UInt8(ascii: "z")).contains(byte) || (UInt8(ascii: "A")...UInt8(ascii: "Z")).contains(byte)
    }
}

/// A chart as SVG.
public struct PlotSVG: Hashable, Sendable {
    /// A standalone SVG document. Titles, legends and captions, which Plot
    /// makes as HTML, are laid out as SVG text above and below the plot.
    public var svg: String
    /// The width in points.
    public var width: Double
    /// The height in points.
    public var height: Double
    /// Plot's warnings, such as a mark whose data looks like it should be
    /// faceted. The chart draws regardless.
    public var warnings: [String]
}

/// Runs Observable Plot in JavaScriptCore and returns SVG, from any thread.
///
/// The renderer keeps one JavaScript context, created on first use, with
/// Swift-DiagramKit's DOM (`WebDOM`) and the bundled Plot. A lock serializes
/// calls. There is no WebKit, network access, clock or timer, and randomness
/// is seeded per chart, so equal specifications and options give equal SVG.
/// JavaScriptCore has no execution deadline here; ``Plot/maximumSourceLength``
/// bounds the input, not the work.
public final class PlotRenderer: @unchecked Sendable {
    /// The renderer used by default.
    public static let shared = PlotRenderer()

    /// Measures text for titles and legends, which this package lays out.
    public let measurer: WebTextMeasurer

    private let lock = NSLock()
    /// Guarded by `lock`.
    private var context: JSContext?
    /// Lays out charts with the notebook look: the same Plot, measuring its
    /// default font as handwriting. Guarded by `lock`.
    private var notebookRenderer: PlotRenderer?

    /// The font Plot's SVG names where the specification sets none; see `FONT_FAMILY` in Engine/src/engine.js.
    static let defaultFontFamily = "system-ui, sans-serif"

    /// The system fonts and the handwriting font, for PDF of the notebook look.
    static let notebookFonts = VectorFontSet.coreText(families: VectorFontSet.commonFamilies + [WebNotebook.fontFamily])

    /// Creates a renderer with its own JavaScript context.
    /// - Parameter measurer: Measures text for titles and legends. The notebook
    ///   look measures in its own font.
    public init(measurer: WebTextMeasurer = .system) {
        self.measurer = measurer
    }

    /// Renders a specification as SVG.
    /// - Throws: ``DiagramError/parse(_:)`` if Plot or the specification
    ///   reader rejects the source, ``DiagramError/tooLong(limit:)``,
    ///   ``DiagramError/invalidOptions(_:)`` for an invalid ID prefix or size,
    ///   and ``DiagramError/engine(_:)`` if the engine fails.
    public func svg(_ source: String, options: PlotOptions = PlotOptions()) throws(DiagramError) -> PlotSVG {
        if options.look == .notebook { return try notebookSVG(source, options: options) }
        guard source.count <= Plot.maximumSourceLength else { throw .tooLong(limit: Plot.maximumSourceLength) }
        var arguments: [String: Any] = ["appearance": options.appearance.rawValue]
        if let prefix = options.idPrefix {
            guard PlotOptions.isValidIDPrefix(prefix) else {
                throw .invalidOptions("invalid ID prefix \"\(prefix)\": use 1 to 64 ASCII letters, digits, - or _, starting with a letter")
            }
            arguments["idPrefix"] = prefix
        }
        if let size = options.defaultSize {
            guard size.width.isFinite, size.height.isFinite, size.width > 0, size.height > 0,
                  size.width <= 100_000, size.height <= 100_000 else {
                throw .invalidOptions("the default size must be positive and at most 100,000 points")
            }
            arguments["width"] = size.width
            arguments["height"] = size.height
        }

        lock.lock()
        defer { lock.unlock() }
        let context = try loadedContext()
        let render: JSValue? = context.evaluateScript("SwiftPlot.render")
        guard let render, render.isObject else {
            self.context = nil
            throw .engine("SwiftPlot.render is missing")
        }
        let result: JSValue? = render.call(withArguments: [source, arguments])
        if let exception = context.exception {
            context.exception = nil
            self.context = nil
            throw .engine(exception.toString() ?? "JavaScript exception")
        }
        guard let value = result?.toDictionary() else { throw .engine("no result") }
        if let message = value["error"] as? String { throw .parse(DiagramDiagnostic(message: message)) }
        guard let svg = value["svg"] as? String, !svg.isEmpty,
              let width = (value["width"] as? NSNumber)?.doubleValue,
              let height = (value["height"] as? NSNumber)?.doubleValue else { throw .engine("no SVG in the result") }
        guard width > 0, height > 0 else {
            throw .parse(DiagramDiagnostic(message: "the chart has no area: \(width) × \(height) points"))
        }
        return PlotSVG(svg: svg, width: width, height: height, warnings: value["warnings"] as? [String] ?? [])
    }

    /// Renders a specification in handwriting and redraws its shapes as if by hand.
    private func notebookSVG(_ source: String, options: PlotOptions) throws(DiagramError) -> PlotSVG {
        var exact = options
        exact.look = .normal
        var chart = try rendererForNotebook().svg(source, options: exact)
        let named = chart.svg.replacingOccurrences(of: "font-family=\"\(Self.defaultFontFamily)\"",
                                                   with: "font-family=\"\(WebNotebook.fontFamily), sans-serif\"")
        chart.svg = try WebNotebook.shared.svg(named)
        return chart
    }

    private func rendererForNotebook() -> PlotRenderer {
        lock.lock()
        defer { lock.unlock() }
        if let notebookRenderer { return notebookRenderer }
        let renderer = PlotRenderer(measurer: WebTextMeasurer { font in
            var font = font
            if font.isGenericFamily && !font.isMonospaced { font.family = WebNotebook.fontFamily }
            return WebTextMeasurer.systemFont(font)
        })
        notebookRenderer = renderer
        return renderer
    }

    /// Loads Plot ahead of the first chart. Failures are reported by the next render.
    public func prewarm() {
        lock.lock()
        defer { lock.unlock() }
        _ = try? loadedContext()
    }

    /// Releases the JavaScript context; the next render creates a new one.
    public func reset() {
        lock.lock()
        defer { lock.unlock() }
        context = nil
        notebookRenderer = nil
    }

    /// The version Plot reports, for tests.
    func bundledVersion() throws(DiagramError) -> String {
        lock.lock()
        defer { lock.unlock() }
        return try loadedContext().evaluateScript("SwiftPlot.version")?.toString() ?? ""
    }

    /// Call with `lock` held.
    private func loadedContext() throws(DiagramError) -> JSContext {
        if let context { return context }
        let created: JSContext? = JSContext()
        guard let context = created else { throw .engine("unable to create a JavaScript context") }
        context.name = "Swift-Plot"
        try WebDOM.install(in: context, measurer: measurer)
        guard let url = Bundle.module.url(forResource: "plot-engine", withExtension: "js"),
              let script = try? String(contentsOf: url, encoding: .utf8) else {
            throw .engine("the bundled plot-engine.js is missing")
        }
        context.evaluateScript(script, withSourceURL: url)
        if let exception = context.exception {
            context.exception = nil
            throw .engine("loading plot-engine.js: \(exception.toString() ?? "exception")")
        }
        self.context = context
        return context
    }
}
