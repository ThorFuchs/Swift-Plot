// SPDX-License-Identifier: Apache-2.0
@_exported import DiagramKitWeb

/// Swift-Plot: Observable Plot charts as vector PDF and SVG.
///
/// A chart is a JSON specification of Plot options and marks (see
/// <doc:SpecificationFormat>). ``PlotRenderer`` runs the bundled Observable
/// Plot in JavaScriptCore on Swift-DiagramKit's shared DOM and returns SVG;
/// ``PlotDiagramEngine`` draws that SVG to PDF with Swift-VectorKit and plugs
/// the engine into a `DiagramRegistry`.
public enum Plot {
    /// The name of this package.
    public static let packageName = "Swift-Plot"
    /// The version of Observable Plot bundled in this package.
    public static let plotVersion = "0.6.19"
    /// Increases whenever this package's output can change for an equal
    /// request and an equal Plot version.
    public static let outputRevision = 1
    /// The engine and the version of its output, stored in
    /// `DiagramArtwork.engineVersion` and part of every persistent cache key.
    public static let engineVersion = "plot-\(plotVersion)+swift-plot.\(outputRevision)"
    /// The longest specification accepted, in Swift characters.
    public static let maximumSourceLength = 4_000_000
}

extension DiagramLanguage {
    /// Observable Plot specifications in Swift-Plot's JSON format.
    public static let observablePlot = DiagramLanguage(id: "observable-plot")!
}
