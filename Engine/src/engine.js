// SPDX-License-Identifier: Apache-2.0
//
// Swift-Plot's JavaScript engine: reads a Plot JSON specification, runs
// Observable Plot against a small in-memory DOM and returns one standalone SVG.
// It runs in JavaScriptCore without a browser, network or timers; the Swift
// side may install `__measureText(text, font)` for text widths.
import * as Plot from "@observablehq/plot";
import {color as d3color} from "d3";

// Swift-DiagramKit's browser surface (DiagramKitWeb dom.js and canvas.js), loaded before this script.
// Plot takes the document as an option, so no globals are installed; canvases serve ramps and rasters.
const DOM = globalThis.DiagramKitDOM;
if (!DOM || !DOM.createCanvas) throw new Error("DiagramKitDOM is missing: load DiagramKitWeb's dom.js and canvas.js first");
// Plot fills canvases with any CSS color; d3 parses them all.
DOM.parseColor = (value) => {
  const c = d3color(value);
  if (!c) return null;
  const {r, g, b, opacity} = c.rgb();
  return [r, g, b, opacity * 255].map((v) => Math.max(0, Math.min(255, Math.round(v))));
};

const SVG_NS = "http://www.w3.org/2000/svg";

/// Marks a specification may use, by Plot function name.
export const MARKS = new Set([
  "area", "areaX", "areaY", "arrow", "auto", "axisFx", "axisFy", "axisX", "axisY", "barX", "barY",
  "bollingerX", "bollingerY", "boxX", "boxY", "cell", "cellX", "cellY", "circle", "cluster", "contour",
  "delaunayLink", "delaunayMesh", "density", "differenceX", "differenceY", "dot", "dotX", "dotY", "frame",
  "geo", "graticule", "gridFx", "gridFy", "gridX", "gridY", "hexagon", "hexgrid", "hull", "image", "line",
  "lineX", "lineY", "linearRegressionX", "linearRegressionY", "link", "raster", "rect", "rectX", "rectY",
  "ruleX", "ruleY", "sphere", "spike", "text", "textX", "textY", "tickX", "tickY", "tip", "tree", "vector",
  "vectorX", "vectorY", "voronoi", "voronoiMesh", "waffleX", "waffleY"
]);

/// Marks that take only options, never data.
const OPTIONS_ONLY_MARKS = new Set(["frame", "graticule", "hexgrid", "sphere"]);

/// Transforms a specification may use. Each takes (argument, options) unless listed in ONE_ARGUMENT.
export const TRANSFORMS = new Set([
  "bin", "binX", "binY", "centroid", "dodgeX", "dodgeY", "filter", "geoCentroid", "group", "groupX", "groupY",
  "groupZ", "hexbin", "map", "mapX", "mapY", "normalize", "normalizeX", "normalizeY", "reverse", "select",
  "selectFirst", "selectLast", "selectMaxX", "selectMaxY", "selectMinX", "selectMinY", "shuffle", "sort",
  "stackX", "stackX1", "stackX2", "stackY", "stackY1", "stackY2", "window", "windowX", "windowY"
]);

const ONE_ARGUMENT = new Set([
  "centroid", "geoCentroid", "reverse", "selectFirst", "selectLast", "selectMaxX", "selectMaxY", "selectMinX",
  "selectMinY", "shuffle"
]);

/// Top-level keys that the engine reads itself and doesn't pass to Plot.
const ENGINE_KEYS = new Set(["$schema", "data", "marks"]);
/// Top-level keys that Plot must not receive from a specification.
const FORBIDDEN_KEYS = new Set(["document", "className", "figure"]);

class SpecError extends Error {}

function fail(message) {
  throw new SpecError(message);
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/// JSON.parse reviver: `{"$date": "2024-05-01"}` becomes a Date.
function revive(key, value) {
  if (isObject(value) && "$date" in value) {
    const keys = Object.keys(value);
    if (keys.length !== 1) fail(`a $date object has only the key $date`);
    const raw = value.$date;
    const date = typeof raw === "number" ? new Date(raw) : typeof raw === "string" ? new Date(raw) : null;
    if (!date || isNaN(date)) fail(`invalid $date ${JSON.stringify(raw)}`);
    return date;
  }
  return value;
}

function resolveData(data, datasets, where) {
  if (data === undefined || data === null) return data;
  if (typeof data === "string") {
    if (!Object.prototype.hasOwnProperty.call(datasets, data)) fail(`${where}: no dataset named ${JSON.stringify(data)}`);
    return datasets[data];
  }
  if (Array.isArray(data)) return data;
  if (isObject(data) && (data.type === "FeatureCollection" || data.type === "Feature" || data.type === "Sphere"
    || data.type === "GeometryCollection" || typeof data.type === "string" && "coordinates" in data)) return data;
  fail(`${where}: data must be an array, GeoJSON or the name of a dataset`);
}

function applyTransforms(transform, options, where) {
  if (transform === undefined) return options;
  const steps = Array.isArray(transform) ? transform : [transform];
  // Plot composes transforms inside out: the first listed runs first on the data.
  for (const [index, step] of steps.entries()) {
    if (!isObject(step) || Object.keys(step).length !== 1) {
      fail(`${where}.transform[${index}] must be an object with one key, the transform name`);
    }
    const [[name, argument]] = Object.entries(step);
    if (!TRANSFORMS.has(name)) fail(`${where}: unknown transform ${JSON.stringify(name)}`);
    if (ONE_ARGUMENT.has(name)) {
      if (argument !== null && !isObject(argument)) fail(`${where}: ${name} takes an options object`);
      options = Plot[name]({...options, ...(argument ?? {})});
    } else {
      options = Plot[name](argument ?? undefined, options);
    }
  }
  return options;
}

function buildMark(spec, index, datasets) {
  const where = `marks[${index}]`;
  if (!isObject(spec)) fail(`${where} must be an object`);
  for (const key of Object.keys(spec)) {
    if (!["mark", "data", "options", "transform"].includes(key)) fail(`${where}: unknown key ${JSON.stringify(key)}`);
  }
  const {mark, options = {}} = spec;
  if (typeof mark !== "string" || !MARKS.has(mark)) fail(`${where}: unknown mark ${JSON.stringify(mark)}`);
  if (!isObject(options)) fail(`${where}.options must be an object`);
  const transformed = applyTransforms(spec.transform, {...options}, where);
  if (OPTIONS_ONLY_MARKS.has(mark)) {
    if (spec.data !== undefined) fail(`${where}: ${mark} takes no data`);
    return Plot[mark](transformed);
  }
  return Plot[mark](resolveData(spec.data, datasets, where), transformed);
}

// MARK: Seeded randomness

let seed = 1;
function random() {
  // Park–Miller; reset before every render so output is reproducible.
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

// MARK: Text

const FONT_FAMILY = "system-ui, sans-serif";

function measure(text, size, weight, family = FONT_FAMILY) {
  return DOM.metrics(`${weight === "bold" ? "bold " : ""}${size}px ${family}`, text).width;
}

/// Splits text into lines no wider than `width`, breaking at spaces.
function wrap(text, width, size, weight, family) {
  const lines = [];
  for (const paragraph of String(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, size, weight, family) > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

// MARK: Composition

const HEADINGS = {
  h2: {size: 16, weight: "bold", opacity: null, gap: 6},
  h3: {size: 13, weight: null, opacity: "0.8", gap: 8},
  figcaption: {size: 11, weight: null, opacity: "0.8", gap: 6}
};

function textBlock(document, text, x, y, width, style, family) {
  const g = document.createElementNS(SVG_NS, "g");
  g.setAttribute("font-size", style.size);
  if (style.weight) g.setAttribute("font-weight", style.weight);
  if (style.opacity) g.setAttribute("fill-opacity", style.opacity);
  g.setAttribute("text-anchor", "start");
  const lines = wrap(text, width, style.size, style.weight, family);
  const lineHeight = Math.round(style.size * 1.25);
  lines.forEach((line, i) => {
    const t = document.createElementNS(SVG_NS, "text");
    t.setAttribute("x", x);
    t.setAttribute("y", y + i * lineHeight + Math.round(style.size * 0.95));
    t.textContent = line;
    g.appendChild(t);
  });
  return {node: g, height: lines.length * lineHeight};
}

function isSVG(node) {
  return node.nodeType === 1 && node.tagName === "svg";
}

/// Lays out a swatches legend (HTML in Plot) as SVG, wrapping at `width`, in the plot's font.
function swatches(document, div, y, width, {family, size}) {
  const g = document.createElementNS(SVG_NS, "g");
  g.setAttribute("font-size", size);
  g.setAttribute("text-anchor", "start");
  const rowHeight = Math.max(33, Math.ceil(size * 1.5));
  let x = 0;
  let row = 0;
  for (const span of div.children) {
    if (span.tagName !== "span") continue;
    const swatch = span.children.find(isSVG);
    const label = span.childNodes.filter((n) => n.nodeType === 3).map((n) => n.data).join("");
    const swatchWidth = swatch ? Number(swatch.getAttribute("width")) || 15 : 0;
    const swatchHeight = swatch ? Number(swatch.getAttribute("height")) || 15 : 0;
    const itemWidth = swatchWidth + (swatch ? 5 : 0) + measure(label, size, null, family) + 10;
    if (x > 0 && x + itemWidth - 10 > width) {
      x = 0;
      row++;
    }
    const middle = y + row * rowHeight + rowHeight / 2;
    if (swatch) {
      swatch.setAttribute("x", x);
      swatch.setAttribute("y", middle - swatchHeight / 2);
      swatch.setAttribute("overflow", "visible");
      g.appendChild(swatch);
    }
    const t = document.createElementNS(SVG_NS, "text");
    t.setAttribute("x", x + swatchWidth + (swatch ? 5 : 0));
    t.setAttribute("y", middle);
    t.setAttribute("dy", "0.35em");
    t.textContent = label;
    g.appendChild(t);
    x += itemWidth;
  }
  return {node: g, height: (row + 1) * rowHeight + 5};
}

/// Turns Plot's figure (headings, HTML legends, the plot, a caption) into one SVG.
function compose(document, figure, foreground) {
  const plot = figure.children.find((n) => isSVG(n) && /(^| )plot-[0-9a-f]+$/.test(n.getAttribute("class") ?? ""))
    ?? figure.children.filter(isSVG).pop();
  const width = Number(plot.getAttribute("width"));
  const font = textFont(plot);
  const parts = [];
  let y = 0;
  for (const child of figure.children) {
    if (child.tagName in HEADINGS) {
      const style = HEADINGS[child.tagName];
      const block = textBlock(document, child.textContent, 0, y, width, style, font.family);
      parts.push(block.node);
      y += block.height + style.gap;
    } else if (child.tagName === "div") {
      const block = swatches(document, child, y, width, font);
      parts.push(block.node);
      y += block.height;
    } else if (isSVG(child)) {
      child.setAttribute("x", 0);
      child.setAttribute("y", y);
      child.setAttribute("overflow", "visible");
      // A ramp legend names its own font; the specified one wins, at the size its layout is made for.
      if (child !== plot && font.family !== FONT_FAMILY) child.setAttribute("font-family", font.family);
      parts.push(child);
      y += Number(child.getAttribute("height")) + (child === plot ? 0 : 5);
    }
  }
  const height = Math.ceil(y);
  return root(document, parts, plot, width, height, foreground);
}

/// Text properties of `style` that titles, legends and captions share with the plot. The size isn't
/// one of them: headings have their own, and `swatches` applies it to the legend.
const SHARED_TEXT_STYLE = ["color", "font-family", "font-style", "font-weight"];

/// The font that `style` gives the plot, for the text this engine lays out.
function textFont(plot) {
  const size = /^\s*(\d*\.?\d+)(px)?\s*$/.exec(plot.style.getPropertyValue("font-size"));
  return {
    family: plot.style.getPropertyValue("font-family") || FONT_FAMILY,
    size: size && Number(size[1]) > 0 ? Number(size[1]) : 10
  };
}

/// Takes a plain background color off the plot and returns it as a rectangle, or null. CSS paints
/// `background` only on an outermost <svg>, and PDF renderers don't paint it at all. Other
/// backgrounds, such as images, can't be a fill and stay where they are.
function takeBackground(document, plot, width, height) {
  for (const property of ["background-color", "background"]) {
    const value = plot.style.getPropertyValue(property);
    if (!value || !(d3color(value)?.opacity > 0)) continue;
    plot.style.removeProperty(property);
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("width", width);
    rect.setAttribute("height", height);
    rect.setAttribute("fill", value);
    return rect;
  }
  return null;
}

function root(document, children, plot, width, height, foreground) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("color", foreground);
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("font-family", FONT_FAMILY);
  for (const property of SHARED_TEXT_STYLE) {
    const value = plot.style.getPropertyValue(property);
    if (value) svg.style.setProperty(property, value);
  }
  const background = takeBackground(document, plot, width, height);
  if (background) svg.appendChild(background);
  for (const child of children) svg.appendChild(child);
  return svg;
}

// MARK: Clean-up

function walk(node, visit) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 1) {
      visit(child);
      walk(child, visit);
    }
  }
}

/// Replaces every CSS `light-dark(a, b)`, which SVG and PDF renderers read as no color or black, with
/// the color of the appearance. Plot fills boxes with one by default.
function resolveLightDark(value, dark) {
  const name = "light-dark(";
  for (let start; (start = value.lastIndexOf(name)) >= 0;) {
    let depth = 0, comma = -1, end = start + name.length;
    for (; end < value.length && !(value[end] === ")" && depth === 0); end++) {
      if (value[end] === "(") depth++;
      else if (value[end] === ")") depth--;
      else if (value[end] === "," && depth === 0) comma = end;
    }
    if (comma < 0 || end === value.length) return value;
    const color = dark ? value.slice(comma + 1, end) : value.slice(start + name.length, comma);
    value = value.slice(0, start) + color.trim() + value.slice(end + 1);
  }
  return value;
}

/// Removes what a static SVG can't use and makes IDs and colors deterministic.
function finish(svg, {idPrefix, background, dark}) {
  const ids = new Map();
  walk(svg, (el) => {
    if (el.tagName === "style" || el.tagName === "title" && el.parentNode?.tagName === "text" && el.parentNode.textContent.startsWith("\u26A0")) {
      el.remove();
      return;
    }
    if (el.tagName === "text" && el.getAttribute("font-family") === "initial" && el.textContent.startsWith("\u26A0")) {
      el.remove();
      return;
    }
    const id = el.getAttribute("id");
    if (id !== null) {
      const renamed = `${idPrefix}${ids.size}`;
      ids.set(id, renamed);
      el.setAttribute("id", renamed);
    }
  });
  const rewrite = (value) => resolveLightDark(value, dark)
    .replace(/url\(#([^)]+)\)/g, (match, id) => ids.has(id) ? `url(#${ids.get(id)})` : match)
    .replace(/var\(--plot-background\)/g, background);
  walk(svg, (el) => {
    for (const [name, value] of el.attributes) {
      if (name === "href" || name === "xlink:href") {
        if (value.startsWith("#") && ids.has(value.slice(1))) el.attributes.set(name, `#${ids.get(value.slice(1))}`);
      } else if (value.includes("url(#") || value.includes("var(--plot-background)") || value.includes("light-dark(")) {
        el.attributes.set(name, rewrite(value));
      }
    }
  });
  return svg;
}

// MARK: Entry point

/// Renders a specification. Returns {svg, width, height, warnings} or {error}.
function render(source, options = {}) {
  const warnings = [];
  globalThis.console = {warn: (m) => warnings.push(String(m)), log() {}, error() {}};
  seed = 1;
  Math.random = random;
  try {
    let spec;
    try {
      spec = JSON.parse(source, revive);
    } catch (error) {
      if (error instanceof SpecError) throw error;
      fail(`invalid JSON: ${error.message}`);
    }
    if (!isObject(spec)) fail("the specification must be a JSON object");
    if (!Array.isArray(spec.marks)) fail("the specification needs a marks array");
    const datasets = spec.data ?? {};
    if (!isObject(datasets)) fail("data must be an object of named datasets");
    const plotOptions = {};
    for (const [key, value] of Object.entries(spec)) {
      if (FORBIDDEN_KEYS.has(key)) fail(`the option ${key} isn't supported`);
      if (!ENGINE_KEYS.has(key)) plotOptions[key] = value;
    }
    if (plotOptions.width === undefined && options.width) plotOptions.width = options.width;
    if (plotOptions.height === undefined && options.height) plotOptions.height = options.height;
    const marks = spec.marks.map((mark, index) => buildMark(mark, index, datasets));
    const dark = options.appearance === "dark";
    const foreground = dark ? "white" : "black";
    const background = dark ? "black" : "white";
    const document = DOM.createDocument();
    const result = Plot.plot({...plotOptions, marks, document});
    let svg;
    if (isSVG(result)) {
      const width = Number(result.getAttribute("width"));
      const height = Number(result.getAttribute("height"));
      result.setAttribute("x", 0);
      result.setAttribute("y", 0);
      svg = root(document, [result], result, width, height, foreground);
    } else {
      svg = compose(document, result, foreground);
    }
    finish(svg, {idPrefix: options.idPrefix ?? "plot-", background, dark});
    return {
      svg: svg.outerHTML,
      width: Number(svg.getAttribute("width")),
      height: Number(svg.getAttribute("height")),
      warnings
    };
  } catch (error) {
    if (error instanceof SpecError || error instanceof Error) return {error: error.message, warnings};
    return {error: String(error), warnings};
  }
}

globalThis.SwiftPlot = {render, version: Plot.version ?? null, marks: [...MARKS], transforms: [...TRANSFORMS]};
