# Swift-Plot

The Observable Plot engine of the Swift diagram family.

## Engine

`Plot` renders [Observable Plot](https://observablehq.com/plot/) charts from a
JSON specification to SVG and vector PDF on macOS 15 and iOS 18:

- Observable Plot 0.6.19 (with D3) runs in JavaScriptCore on the shared DOM of
  [Swift-DiagramKit](https://github.com/ThorFuchs/Swift-DiagramKit)'s
  `DiagramKitWeb`, without WebKit, network, clock or timers. Output is
  deterministic.
- Titles, subtitles, captions and swatch legends (HTML in Plot) are laid out
  as SVG; continuous legends and rasters embed PNG.
- [Swift-VectorKit](https://github.com/ThorFuchs/Swift-VectorKit) draws the
  SVG as PDF. `PlotDiagramEngine` plugs into a `DiagramRegistry` as the
  `observable-plot` language (fence `observable-plot`, files `*.plot.json`).

```swift
import Plot

let registry = try DiagramRegistry([PlotDiagramEngine.registration])
let artwork = try await registry.render(DiagramRequest(language: .observablePlot, source: json))
```

The [specification format](Sources/Plot/Plot.docc/SpecificationFormat.md)
passes Plot's options through and lists marks with `mark`, `data`, `options`
and `transform`. The [example catalogue](Examples/Catalog/README.md) has 129
original charts of 25 types. The JavaScript
bundle is built from [Engine](Engine/) (`npm ci --ignore-scripts && npm run
build`), pinned by `Engine/package-lock.json` and recorded in
[Upstream.json](Upstream.json); third-party licences are in
[Licenses/THIRD-PARTY.md](Licenses/THIRD-PARTY.md).

Tests: `swift test` (macOS), and `cd Engine && npm test` runs the bundle in a
bare Node context with Swift-DiagramKit's DiagramKitWeb scripts (set
`DIAGRAMKIT_WEB` to their folder if Swift-DiagramKit isn't checked out next to
this repository). Releases: a pull request that
changes `VERSION` tags the release when merged.

## Diagram types

The catalogue of diagram types began in this repository and has moved:

- [Swift-Diagram-Catalog](https://github.com/ThorFuchs/Swift-Diagram-Catalog) says what each type
  means and which data it takes.
- [Swift-Diagram-Engine](https://github.com/ThorFuchs/Swift-Diagram-Engine) has the recipes that turn
  such data into Plot specifications, and the records of the
  [discovery and qualification](https://github.com/ThorFuchs/Swift-Diagram-Engine/tree/main/catalog).

## Swift package

`Plot` is the Swift package of this engine. It uses
[Swift-DiagramKit](https://github.com/ThorFuchs/Swift-DiagramKit) and
[Swift-VectorKit](https://github.com/ThorFuchs/Swift-VectorKit), and
[Swift-Diagram-Engine](https://github.com/ThorFuchs/Swift-Diagram-Engine) puts it next to the
other engines.
