// SPDX-License-Identifier: Apache-2.0
// Loads Swift-DiagramKit's dom.js and the built plot-engine.js into a bare V8 context, which, like
// JavaScriptCore without WebKit, has no DOM, console, timers or module loader.
import {existsSync, readFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const domCandidates = [
  process.env.DIAGRAMKIT_DOM,
  join(root, ".build/checkouts/Swift-DiagramKit/Sources/DiagramKitWeb/Resources/dom.js"),
  join(root, "../Swift-DiagramKit/Sources/DiagramKitWeb/Resources/dom.js")
].filter(Boolean);
export const domPath = domCandidates.find((path) => existsSync(path));
if (!domPath) throw new Error(`Swift-DiagramKit's dom.js not found; set DIAGRAMKIT_DOM. Tried ${domCandidates.join(", ")}`);
export const examples = join(root, "Examples");

export function createEngine() {
  const context = vm.createContext({});
  vm.runInContext(readFileSync(domPath, "utf8"), context, {filename: "dom.js"});
  vm.runInContext(readFileSync(join(root, "Sources/Plot/Resources/plot-engine.js"), "utf8"), context, {filename: "plot-engine.js"});
  return {
    context,
    render(source, options = {}) {
      context.__source = source;
      context.__options = JSON.stringify(options);
      return JSON.parse(vm.runInContext("JSON.stringify(SwiftPlot.render(__source, JSON.parse(__options)))", context));
    }
  };
}
