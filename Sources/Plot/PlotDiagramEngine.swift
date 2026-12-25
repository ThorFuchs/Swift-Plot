// SPDX-License-Identifier: Apache-2.0
import DiagramKitWeb
import Foundation
import VectorKit

/// Observable Plot charts as a Swift-DiagramKit engine: SVG from
/// ``PlotRenderer`` in JavaScriptCore, vector PDF from Swift-VectorKit, both
/// off the main actor.
///
/// ```swift
/// let registry = try DiagramRegistry([PlotDiagramEngine.registration])
/// let request = DiagramRequest(language: .observablePlot, source: json)
/// let artwork = try await registry.render(request)
/// ```
@MainActor
public final class PlotDiagramEngine: DiagramEngine {
    public nonisolated static let descriptor = DiagramEngineDescriptor(
        language: .observablePlot, displayName: "Observable Plot",
        engineVersion: Plot.engineVersion, upstreamVersion: Plot.plotVersion,
        package: Plot.packageName, fenceNames: ["observable-plot"], fileExtensions: ["plot.json"],
        sourceFormat: .json, maximumSourceLength: Plot.maximumSourceLength, supportsDarkAppearance: true)

    /// A registration that creates an engine with the shared renderer.
    public nonisolated static var registration: DiagramRegistry.Registration {
        DiagramRegistry.Registration(descriptor: descriptor) { PlotDiagramEngine() }
    }

    /// The renderer that makes the SVG.
    public nonisolated let renderer: PlotRenderer
    /// Draws the SVG as PDF.
    public nonisolated let vectorRenderer: VectorRenderer

    /// Results that depend on the request alone: artwork and rejected sources.
    private var cache: [DiagramRequest: Result<DiagramArtwork, DiagramError>] = [:]
    private var cacheOrder: [DiagramRequest] = []
    /// The most results ``cached(_:)`` keeps.
    public var cacheLimit = 64

    public init(renderer: PlotRenderer = .shared, vectorRenderer: VectorRenderer = VectorRenderer()) {
        self.renderer = renderer
        self.vectorRenderer = vectorRenderer
    }

    /// The options a request draws with. `chartSize` is the default size:
    /// a width or height in the specification wins. Of the style, it reads the look.
    public nonisolated static func options(for request: DiagramRequest) -> PlotOptions {
        var options = PlotOptions(appearance: request.appearance, defaultSize: request.chartSize, idPrefix: request.idPrefix)
        options.look = request.style?.look ?? .normal
        return options
    }

    public func render(_ request: DiagramRequest) async throws -> DiagramArtwork {
        guard request.language == .observablePlot else { throw DiagramError.unsupportedLanguage(request.language) }
        if let cached = cache[request] { return try cached.get() }
        let renderer = renderer, vectorRenderer = vectorRenderer
        let result = await Task.detached(priority: Task.currentPriority) {
            Self.artwork(for: request, renderer: renderer, vectorRenderer: vectorRenderer)
        }.value
        try Task.checkCancellation()
        if case .failure(let error) = result, error.isTransient { throw error }
        store(result, for: request)
        return try result.get()
    }

    public func cached(_ request: DiagramRequest) -> Result<DiagramArtwork, DiagramError>? {
        cache[request]
    }

    public func prewarm() async {
        let renderer = renderer
        await Task.detached(priority: .utility) { renderer.prewarm() }.value
    }

    public func reset() {
        cache.removeAll()
        cacheOrder.removeAll()
        renderer.reset()
    }

    private func store(_ result: Result<DiagramArtwork, DiagramError>, for request: DiagramRequest) {
        guard cacheLimit > 0 else { return }
        if cache.updateValue(result, forKey: request) == nil { cacheOrder.append(request) }
        while cacheOrder.count > cacheLimit { cache[cacheOrder.removeFirst()] = nil }
    }

    /// Draws a request synchronously on the calling thread.
    public nonisolated static func artwork(for request: DiagramRequest, renderer: PlotRenderer = .shared,
                                           vectorRenderer: VectorRenderer = VectorRenderer())
        -> Result<DiagramArtwork, DiagramError> {
        do throws(DiagramError) {
            let options = options(for: request)
            let chart = try renderer.svg(request.source, options: options)
            var vectorRenderer = vectorRenderer
            if options.look == .notebook { vectorRenderer.fonts = PlotRenderer.notebookFonts }
            let pdf: VectorPDF
            do {
                pdf = try vectorRenderer.pdf(from: chart.svg)
            } catch {
                throw DiagramError.engine("drawing the PDF: \(error)")
            }
            return .success(DiagramArtwork(language: request.language, pdf: pdf.data, svg: chart.svg,
                                           width: chart.width, height: chart.height, engineVersion: Plot.engineVersion))
        } catch {
            return .failure(error)
        }
    }
}
