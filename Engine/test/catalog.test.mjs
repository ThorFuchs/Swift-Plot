// SPDX-License-Identifier: Apache-2.0
// The example catalogue in Examples/Catalog: its manifest is complete and every example draws without warnings.
import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {join} from "node:path";
import {test} from "node:test";
import {createEngine, examples} from "./context.mjs";

const catalogue = join(examples, "Catalog");
const manifest = JSON.parse(readFileSync(join(catalogue, "catalog.json"), "utf8"));
const engine = createEngine();

test("the manifest lists every example once, tiers first", () => {
  assert.equal(manifest.engine, "plot");
  assert.deepEqual(manifest.tiers, ["simple", "advanced", "showcase"]);
  assert.equal(new Set(manifest.types.map((type) => type.id)).size, manifest.types.length);
  const listed = [];
  for (const type of manifest.types) {
    assert.deepEqual(type.examples.slice(0, 3).map((example) => example.tier), manifest.tiers, type.id);
    assert.ok(type.examples.slice(3).every((example) => example.tier === undefined), `${type.id}: variations have no tier`);
    for (const example of type.examples) {
      assert.ok(example.file.startsWith(`${type.id}/${example.tier ?? "variation"}-`), example.file);
      assert.ok(example.title && example.summary, example.file);
      assert.ok(example.features.length >= 2 && example.features.length <= 6, example.file);
      listed.push(example.file);
    }
  }
  const onDisk = readdirSync(catalogue, {recursive: true}).map((name) => name.replaceAll("\\", "/"))
    .filter((name) => name.endsWith(".plot.json"));
  assert.deepEqual(listed.sort(), onDisk.sort());
});

for (const example of manifest.types.flatMap((type) => type.examples)) {
  test(`draws ${example.file}`, () => {
    const source = readFileSync(join(catalogue, example.file), "utf8");
    assert.doesNotMatch(source, /https?:|data:/, "examples load nothing");
    for (const appearance of ["light", "dark"]) {
      const result = engine.render(source, {appearance});
      assert.equal(result.error, undefined, result.error);
      assert.deepEqual([...result.warnings], [], "no warnings");
      assert.doesNotMatch(result.svg, /NaN|undefined/);
      const shapes = result.svg.match(/<(path|rect|line|circle|polygon|text)[\s>]/g) ?? [];
      assert.ok(shapes.length >= 5 || result.svg.includes("<image"), "draws marks or a raster");
    }
  });
}
