# ``Plot``

Observable Plot charts as vector PDF and SVG, as a Swift-DiagramKit engine.

## Overview

A chart is a JSON specification: Plot's own options plus a list of marks with
their data, options and transforms. ``PlotRenderer`` runs the bundled
Observable Plot in JavaScriptCore on Swift-DiagramKit's shared DOM and
returns one standalone SVG; ``PlotDiagramEngine`` draws it to PDF with
Swift-VectorKit and registers the `observable-plot` language.

```swift
import Plot

let json = #"""
{"marks": [{"mark": "barY", "data": [{"a": "x", "b": 3}, {"a": "y", "b": 5}], "options": {"x": "a", "y": "b"}}]}
"""#
let registry = try DiagramRegistry([PlotDiagramEngine.registration])
let artwork = try await registry.render(DiagramRequest(language: .observablePlot, source: json))
```

## Topics

### Specifications

- <doc:SpecificationFormat>

### Rendering

- ``PlotRenderer``
- ``PlotOptions``
- ``PlotSVG``
- ``PlotDiagramEngine``
