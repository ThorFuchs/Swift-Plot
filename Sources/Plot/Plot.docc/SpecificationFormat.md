# Specification format

Plot charts as JSON, close to Observable Plot's JavaScript API.

## Overview

A specification is a JSON object. Every key except `data` and `marks` is a
[Plot option](https://observablehq.com/plot/features/plots) passed through
unchanged: `width`, `height`, margins, `title`, `subtitle`, `caption`,
`grid`, `x`, `y`, `color`, `r`, `fx`, `fy`, `facet`, `projection` and so on.

```json
{
  "title": "Bill size",
  "color": {"legend": true},
  "data": {"penguins": [{"species": "Adelie", "bill_length": 39.1, "bill_depth": 18.7}]},
  "marks": [
    {"mark": "dot", "data": "penguins", "options": {"x": "bill_length", "y": "bill_depth", "fill": "species"}},
    {"mark": "barY", "data": "penguins", "options": {"x": "species"}, "transform": {"groupX": {"y": "count"}}}
  ]
}
```

### Marks

Each entry of `marks` has these keys:

- `mark`: a Plot mark function, such as `dot`, `barY`, `lineY`, `areaY`,
  `rectY`, `cell`, `text`, `ruleY`, `tickX`, `boxY`, `geo`, `density`,
  `contour`, `raster`, `tree`, `link`, `arrow`, `vector`, `waffleY`, `frame`,
  `sphere` or `graticule`. Interactive marks (`tip`) draw nothing.
- `data`: an array, GeoJSON, or the name of a dataset in the top-level
  `data` object. `frame`, `sphere`, `graticule` and `hexgrid` take none.
- `options`: the mark's options. Strings name fields or are constants,
  following Plot's rules; channel objects such as `{"value": "a", "scale": "x"}`
  work too. Functions can't be expressed.
- `transform`: one transform as `{"name": argument}`, or a list of them, the
  first applied first. `{"groupX": {"y": "count"}}` is `Plot.groupX({y: "count"}, options)`;
  `{"stackY": {"order": "sum"}}` is `Plot.stackY({order: "sum"}, options)`.
  Transforms that take only options, such as `selectFirst`, merge their
  argument into the options.

### Dates

ISO 8601 strings in data are dates wherever Plot expects them, as in
Plot itself. Elsewhere, such as a scale `domain`, write `{"$date": "2024-05-01"}`,
or a number of milliseconds since 1970.

### Output

The SVG is drawn for a transparent background in `currentColor`, which is
black for the light appearance and white for the dark one. A color in
`style.background` fills the whole drawing, titles and legends included, in
SVG and PDF; other CSS backgrounds, such as gradients, aren't drawn. The
`color` and font of `style` apply to titles, legends and captions too, and
its `fontSize`, in pixels, to swatch legends. Titles, subtitles,
captions and swatch legends, which Plot makes as HTML, are laid out as SVG
text measured with CoreText; continuous legends and raster marks embed PNG
images. IDs take ``PlotOptions/idPrefix``, and randomness is seeded, so equal
specifications draw equal bytes.

### The notebook look

``PlotOptions/look`` set to `.notebook`, or `DiagramStyle.look` in a request,
draws wavering lines and hatched areas on the same layout. Text that has no
font of its own is set in Noteworthy, the handwriting font of the system. Areas
stay plain where hatching would harm reading, as in contours and maps.

### Limits

A specification is at most ``Plot/maximumSourceLength`` characters. Plot
warnings don't fail a chart; ``PlotSVG/warnings`` holds them. Options that
need a browser, such as tips, pointers and `className`, are ignored or
rejected, and `document` is reserved for the engine.
