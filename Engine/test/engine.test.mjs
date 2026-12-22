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

test("light-dark() colors become the color of the appearance", () => {
  const box = JSON.stringify({marks: [{mark: "boxY", data: [1, 2, 3, 4, 9]}]});
  assert.match(engine.render(box).svg, /<g aria-label="bar" fill="#ccc"/);
  assert.match(engine.render(box, {appearance: "dark"}).svg, /<g aria-label="bar" fill="#555"/);
  const own = JSON.stringify({marks: [{mark: "ruleY", data: [0], options: {stroke: "light-dark(rgb(1, 2, 3), light-dark(red, rgba(4, 5, 6, 0.5)))"}}]});
  assert.match(engine.render(own).svg, /stroke="rgb\(1, 2, 3\)"/);
  assert.match(engine.render(own, {appearance: "dark"}).svg, /stroke="rgba\(4, 5, 6, 0.5\)"/);
  for (const spec of [box, own]) assert.doesNotMatch(engine.render(spec).svg, /light-dark/);
});

const styled = (style, color = {legend: true}) => JSON.stringify({
  width: 380, height: 262, title: "Sales", style,
  color: {domain: ["Partner", "Direkt"], range: ["#ACD2BD", "#B5D2F0"], ...color},
  marks: [{mark: "barY", data: [{segment: "Partner", value: 75}, {segment: "Direkt", value: 125}], options: {x: "segment", y: "value", fill: "segment"}}]
});

test("the background fills the whole drawing, legend and title included", () => {
  for (const spec of [styled({background: "#222D36"}), styled({backgroundColor: "#222D36"}), styled({background: "#222D36"}, {legend: false})]) {
    const {svg, width, height} = engine.render(spec);
    assert.match(svg, new RegExp(`^<svg[^>]*><rect width="${width}" height="${height}" fill="#222D36"/>`));
    assert.doesNotMatch(svg, /background/);
  }
  const plain = JSON.stringify({style: {background: "tomato"}, marks: [{mark: "ruleY", data: [0]}]});
  assert.match(engine.render(plain).svg, /^<svg[^>]*><rect width="640" height="\d+" fill="tomato"\/>/);
});

test("without a background color the drawing stays transparent", () => {
  for (const style of [undefined, {color: "red"}, {background: "none"}, {background: "transparent"}]) {
    assert.doesNotMatch(engine.render(styled(style)).svg, /^<svg[^>]*><rect/);
  }
});

test("titles and legends take the specified text style", () => {
  const {svg} = engine.render(styled({color: "#F0F2EF", fontFamily: "Georgia", fontSize: "14px"}));
  assert.match(svg, /^<svg[^>]* style="color:#F0F2EF;font-family:Georgia"/);
  assert.match(svg, /<g font-size="14" text-anchor="start"><svg[^]*?>Partner<\/text>/);
  assert.match(engine.render(styled()).svg, /<g font-size="10" text-anchor="start"><svg/);
  const ramp = {title: "Ramp", style: {fontFamily: "Georgia"}, color: {legend: true}, marks: [{mark: "dot", data: [1, 2], options: {x: [1, 2], fill: [1, 2]}}]};
  assert.doesNotMatch(engine.render(JSON.stringify(ramp)).svg.replace(/^<svg[^>]*>/, "").replace(/<svg class="plot-[^]*/, ""), /system-ui/);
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
