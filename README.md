# Swift-Plot

The Observable Plot engine of the Swift diagram family, and the semantic
catalog of Plot chart specimens.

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

## Catalog

This repository also holds a semantic catalog of Plot chart specimens. All
catalog decisions are draft; the catalog moves to Swift-Diagrams as
`DiagramCatalog`.

## Start here

- [Catalog design](docs/catalog-design.md): data group → family → specimen; semantic selection and split rules.
- [Taxonomy](catalog/taxonomy.yaml): 7 primary data-shape groups and 60 proposed chart families.
- [Official Gallery intake](catalog/sources/plot-gallery.tsv): 221 observed gallery card occurrences, ten sections, provisional family triage.
- [Official Gallery discovery R1](docs/official-gallery-r1.md): all 221 exact target links and per-card decisions; partial notebook-code evidence.
- [R1 review ledger](catalog/sources/official-gallery-r1.tsv): dispositions, evidence levels, target IDs and rationales.
- [Capabilities and holds](catalog/sources/official-gallery-features.yaml): cross-cutting features, unresolved candidates and native routing.
- [Extended discovery R2](docs/extended-discovery-r2.md): 603 additional evidence occurrences, including 450 pinned API examples; 26 new specimens.
- [R2 review ledger](catalog/sources/extended-discovery-r2.tsv): source-specific evidence, overlap links and semantic dispositions.
- [Deep discovery R2B](docs/deep-discovery-r2b.md): 611 linked source targets, all 1,008 evidence occurrences individually classified, 14 new draft specimens; live review partially rate limited.
- [R2B target ledger](catalog/sources/deep-target-review-r2b.tsv) and [occurrence ledger](catalog/sources/deep-occurrence-review-r2b.tsv).
- [Deep discovery R2C](docs/deep-discovery-r2c.md): 449 index searches, 611 target reconciliation rows, all 72 prior hold occurrences and 71 adjacent D3 occurrences revisited; 15 additional draft specimens.
- [R2C search attempts](catalog/sources/deep-search-attempts-r2c.tsv), [target reconciliation](catalog/sources/deep-target-reconciliation-r2c.tsv) and [semantic closure](catalog/sources/deep-occurrence-closure-r2c.tsv).
- [Final discovery and taxonomy consolidation R2D](docs/final-discovery-r2d.md): 26 prior holds, 85 observed collection memberships, 28 identifiable nested compositions, 2 new families and 3 additional draft specimens; bounded review, source holds remain.
- [R2D evidence ledger](catalog/sources/final-discovery-r2d.tsv).
- [R3A qualification entry](docs/qualification-r3a.md): bounded discovery closure, complete family/specimen review overlay and first selected cross-record predicate qualification.
- [R3A.1 structural ontology refinement](docs/structural-ontology-r3a1.md): ten proposed semantic data models, all 143 stable specimen bindings, separate named-role framework candidates.
- [Source registry](catalog/sources/registry.yaml): staged discovery of all identified source collections.
- [Specimens](catalog/specimens/): 143 independently authored, schema-governed draft specimens (17 R0 + 68 R1 + 26 R2 + 14 R2B + 15 R2C + 3 R2D).
- [Rhoe-Graphics alignment](docs/rhoe-alignment.md): prior profile evidence and unresolved boundaries.
- [Discovery plan](docs/discovery-plan.md): systematic source review and completion gates.

Each specimen defines semantic intent, admissible normalized data and context,
constraints, parameter JSON Schema, upstream inspiration links and an original
synthetic example. Plot API sketches are illustrative, not Liquid recipes or
runtime-qualified implementations.

## Verify the catalog

In a Python environment with PyYAML and jsonschema:

```sh
python3 -m pip install -r requirements-catalog.txt
python3 tools/validate_catalog.py
python3 tools/validate_qualification_r3a.py
python3 tools/qualify_semantics_r3a.py
python3 tools/validate_ontology_r3a1.py
```

With Node available, the validator additionally syntax-checks the fixed
JavaScript snippets without executing Plot. It does not render them or certify
analytical correctness. See the [discovery plan](docs/discovery-plan.md) for
later stages.

The R3A qualification scripts check the review overlay and selected semantic predicates only, not a full admission engine.

The repository uses Apache-2.0. Upstream notebook titles and links are
bibliographic references; no notebooks, upstream data, chart images or example
programs are vendored as part of this catalog.

### X01 cross-engine gallery discovery

[Separate cross-engine inventory and Rhoe Graphics reconciliation](docs/cross-engine-gallery-x01.md): 501 example observations from seven engines, all source-pinned, with a primary semantic classification or explicit scope disposition. This does not admit any new Plot specimen or Story/Board projection.

### X02 seven role-structured reference contracts

[Bounded role-contract qualification](docs/role-contract-qualification-x02.md):
three unchanged R3A.1 contracts, four additional sidecar candidates, 146 executable cases, 21 direct Gallery family observations and five mechanism-only neighbors. The 143 Plot specimens remain unchanged. Run `python3 tools/validate_role_contracts_x02.py`. No production admission, renderer, source adapter or layout solver is implied.

### X03A engine portfolio checkpoint

[Engine portfolio and realization architecture](docs/engine-portfolio-x03a.md):
all seven Gallery engine packages, Plot, native Temporal Graphics, planned standalone Cartography (D3 Geo + Natural Earth), and explicitly deferred Penrose. Swift-Diagrams and Swift-VectorKit are separate infrastructure. Run `python3 tools/validate_engine_portfolio_x03a.py`.

### X04 unified visualization catalogue

[Unified catalogue powerwave](docs/unified-catalog-x04.md) · [active scope](catalog/unified-x04/active-engine-scope.yaml) · [three-level taxonomy](catalog/unified-x04/taxonomy.yaml) · [profile index](catalog/unified-x04/profiles.tsv).

11 candidate semantic models, 109 family IDs, 267 conceptual semantic profile
placements and 730 source/fixture records (627 curated + 40 committed native
references + 63 source-defined native cases). All six existing package catalogues
were matched path-for-path and blob-for-blob to X01. KaTeX/typesetting and Penrose
are outside active scope; their historical evidence remains unchanged. Cartography
is planned and has no current specimens. Run `python3 tools/validate_unified_x04.py`.
This does not admit any engine or external profile data contract.

### X05 cartography and color graphics extension (historical snapshot)

[Unified X05 extension](docs/unified-catalog-x05.md) · [merged taxonomy](catalog/unified-x05/taxonomy.yaml) · [merged profile index](catalog/unified-x05/profiles.tsv) · [active scope](catalog/unified-x05/active-engine-scope.yaml) · [Color Graphics design](docs/color-graphics-x05.md).

12 semantic models, 117 family IDs and 287 semantic profiles. The 730 X04 source/fixture records remain unchanged; X05 adds a source-pinned crosswalk of 27 Cartography design recipes and 15 illustrative declarations, plus ten Color-native profiles (eight prior Rhoe candidates and two semantic-role extensions). No new rendered specimens, engine binding, catalog resource admission or runtime qualification. X04 remains the frozen evidence census. Run `python3 tools/validate_unified_x05.py` for metadata consistency.

### X06 unified visualization scope baseline (current design catalogue)

[Scope and semantic qualification](docs/unified-catalog-x06.md) · [taxonomy](catalog/unified-x06/taxonomy.yaml) · [models](catalog/unified-x06/models.tsv) · [families](catalog/unified-x06/families.tsv) · [profiles](catalog/unified-x06/profiles.tsv) · [engine scope](catalog/unified-x06/active-engine-scope.yaml) · [supplemental specimens](catalog/unified-x06/supplemental-specimens.tsv).

10 engine scopes, 12 semantic models, 122 distinct family IDs (130 scoped placements), 294 semantic profiles and 13 auxiliary placements. All 730 historical source/fixture records are preserved; 200 supplemental source-defined references track Color R1 and the Temporal parallel branch without claiming rendered admission. Stable qualified selector: model/family/profile. Icons, flags, fonts and other non-visualization asset libraries are out of scope. Run `python3 tools/validate_unified_x06.py` for metadata checks; no new runtime, build or render qualification.

## Swift package

`Plot` is the Swift package of this engine. Like every engine it sits above
[Swift-DiagramKit](https://github.com/ThorFuchs/Swift-DiagramKit):

```
Swift-Fonts → Swift-Typography ─┐
              Swift-Color ──────┴→ Swift-DesignTokens → Swift-DiagramKit → engines → Swift-Diagrams
```

The package is a scaffold so far; the engine code follows.
