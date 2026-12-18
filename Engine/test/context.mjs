// SPDX-License-Identifier: Apache-2.0
// Loads Swift-DiagramKit's browser surface (runtime.js, dom.js, canvas.js) and the built plot-engine.js into a bare V8 context, which, like
// JavaScriptCore without WebKit, has no DOM, console, timers or module loader.
import {existsSync, readFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const candidates = [
  process.env.DIAGRAMKIT_WEB,
  join(root, ".build/checkouts/Swift-DiagramKit/Sources/DiagramKitWeb/Resources"),
  join(root, "../Swift-DiagramKit/Sources/DiagramKitWeb/Resources")
].filter(Boolean);
export const webPath = candidates.find((path) => existsSync(join(path, "dom.js")));
if (!webPath) throw new Error(`Swift-DiagramKit's DiagramKitWeb resources not found; set DIAGRAMKIT_WEB. Tried ${candidates.join(", ")}`);
export const examples = join(root, "Examples");

export function createEngine() {
  const context = vm.createContext({});
  // The same scripts, in the same order, as WebDOM.install(in:measurer:).
  for (const name of ["runtime.js", "dom.js", "canvas.js"]) {
    vm.runInContext(readFileSync(join(webPath, name), "utf8"), context, {filename: name});
  }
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
