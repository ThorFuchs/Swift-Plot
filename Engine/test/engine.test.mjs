// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {join} from "node:path";
import {test} from "node:test";
import {createEngine, examples} from "./context.mjs";

const engine = createEngine();

for (const file of readdirSync(examples).filter((name) => name.endsWith(".plot.json")).sort()) {
  test(`renders ${file}`, () => {
    const source = readFileSync(join(examples, file), "utf8");
    const result = engine.render(source);
    assert.equal(result.error, undefined, result.error);
    assert.match(result.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" xmlns:xlink=/);
    assert.ok(result.width > 0 && result.height > 0);
    assert.doesNotMatch(result.svg, /<(div|span|figure|h2|h3|figcaption|style)[\s>]/);
    assert.doesNotMatch(result.svg, /var\(--plot-background\)|\u26a0/);
    assert.deepEqual(engine.render(source), result, "output is deterministic");
  });
}

test("a fresh context draws the same bytes", () => {
  const source = readFileSync(join(examples, "facets.plot.json"), "utf8");
  assert.equal(createEngine().render(source).svg, engine.render(source).svg);
});

test("legends and titles become SVG", () => {
  const {svg, height} = engine.render(readFileSync(join(examples, "scatter.plot.json"), "utf8"));
  assert.match(svg, />Bill size<\/text>/);
  assert.match(svg, />Adelie<\/text>/);
  assert.ok(height > 400);
});

test("ramps and rasters embed PNG images", () => {
  const {svg} = engine.render(readFileSync(join(examples, "raster.plot.json"), "utf8"));
  assert.match(svg, /href="data:image\/png;base64,iVBORw0KGgo/);
});

test("IDs take the prefix and references follow", () => {
  const spec = {marks: [{mark: "dot", data: [{x: 1, y: 2}], options: {x: "x", y: "y", clip: true}}]};
  const {svg} = engine.render(JSON.stringify(spec), {idPrefix: "chart7-"});
  assert.match(svg, /id="chart7-0"/);
  assert.match(svg, /clip-path="url\(#chart7-0\)"/);
});

test("appearance sets the foreground color", () => {
  const spec = JSON.stringify({marks: [{mark: "ruleY", data: [0]}]});
  assert.match(engine.render(spec).svg, /^<svg[^>]* color="black"/);
  assert.match(engine.render(spec, {appearance: "dark"}).svg, /^<svg[^>]* color="white"/);
});

test("default size comes from the options", () => {
  const spec = JSON.stringify({marks: [{mark: "ruleY", data: [0]}]});
  const result = engine.render(spec, {width: 300, height: 200});
  assert.equal(result.width, 300);
  assert.equal(result.height, 200);
  assert.equal(engine.render(JSON.stringify({width: 500, marks: []}), {width: 300}).width, 500);
});

test("text is escaped", () => {
  const {svg} = engine.render(JSON.stringify({title: "<a & b>", marks: [{mark: "text", data: ["<script>"], options: {text: (0, "d => d"), x: 0}}]}));
  assert.doesNotMatch(svg, /<script>|<a & b>/);
});

for (const [name, spec, message] of [
  ["not JSON", "{", /invalid JSON/],
  ["not an object", "[]", /JSON object/],
  ["no marks", "{}", /marks array/],
  ["unknown mark", `{"marks":[{"mark":"eval"}]}`, /unknown mark "eval"/],
  ["unknown key", `{"marks":[{"mark":"dot","encoding":{}}]}`, /unknown key "encoding"/],
  ["unknown transform", `{"marks":[{"mark":"dot","data":[],"transform":{"constructor":{}}}]}`, /unknown transform/],
  ["missing dataset", `{"marks":[{"mark":"dot","data":"nope"}]}`, /no dataset named "nope"/],
  ["forbidden option", `{"document":{},"marks":[]}`, /document isn't supported/],
  ["bad date", `{"marks":[],"x":{"domain":[{"$date":"soon"}]}}`, /invalid \$date/],
  ["data on frame", `{"marks":[{"mark":"frame","data":[]}]}`, /frame takes no data/],
  ["Plot rejects options", `{"marks":[{"mark":"dot","data":[1],"options":{"x":"a"}}],"x":{"type":"nonsense"}}`, /unknown scale type/]
]) {
  test(`rejects ${name}`, () => {
    const result = engine.render(spec);
    assert.equal(result.svg, undefined);
    assert.match(result.error, message);
  });
}

test("tips and pointers draw statically without failing", () => {
  const spec = {marks: [{mark: "dot", data: [{x: 1, y: 2}], options: {x: "x", y: "y", tip: true}}]};
  const result = engine.render(JSON.stringify(spec));
  assert.equal(result.error, undefined);
  assert.equal(result.width, 640);
});
