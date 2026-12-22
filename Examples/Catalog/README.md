# Example catalogue

The official examples of Swift-Plot: one folder per chart type and a manifest
that describes them. They are original, written for this package with invented
data, and licensed like the rest of the repository (Apache-2.0). The gallery
of Observable Plot served as a list of chart forms to cover; no notebook, code
or data was copied from it.

The gallery app of
[Swift-Diagram-Engine](https://github.com/ThorFuchs/Swift-Diagram-Engine)
(`Apps/DiagramGallery`) copies this folder, so it is the single source of truth
for the gallery's Observable Plot section.

## Tiers and variations

Every type starts with exactly one example per tier, in this order:

| Tier | What it shows |
| --- | --- |
| `simple` | The smallest chart that shows what the type is for. A starting point to copy. |
| `advanced` | A realistic chart that uses the type's important options. |
| `showcase` | A polished chart with a title, custom colours and several layers. |

After these a type can list any number of **variations**: further forms of the
type, such as a waterfall, a population pyramid or a bullet chart under `bar`.
A variation has no `tier` key, and its title names the form first
("Waterfall: the allotment’s year").

## What is covered

The 25 types cover every mark family of the bundled Observable Plot, the
transforms, projections, facets and axes. Left out are pointer interactions and
tooltips, because the package draws still pictures, options that need a
JavaScript function, which JSON can't express, and images from the network.

## Manifest

`catalog.json` lists the types in display order and their examples:

- `id` is the folder name; `symbol` is an SF Symbols 6 name.
- `file` is `<type-id>/<tier>-<slug>.plot.json`, or
  `<type-id>/variation-<slug>.plot.json`.
- `features` lists 2 to 6 options the example demonstrates.
- `darkSafe` is `true` when the example reads well in the dark appearance.
- `size` is the plot's width and height in points, when the file sets one.
  Titles and legends add to the height.

## Writing an example

Each file is one JSON specification that renders on its own: no URLs, no
engine warnings, colours that work on a light and a dark background, and no
real companies, brands or people. Add the file, list it in `catalog.json`, and
run the tests:

```sh
cd Engine && npm test
swift test
```
