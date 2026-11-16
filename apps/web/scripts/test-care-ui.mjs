import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outfile = path.join(root, ".care-ui-test/tests.cjs");
await build({
  entryPoints: [path.join(root, "scripts/care.ui.tsx")],
  outfile,
  bundle: true,
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  external: [
    "react",
    "react-dom",
    "react-dom/client",
    "react-dom/test-utils",
    "@testing-library/react",
    "@testing-library/user-event",
  ],
  loader: { ".css": "empty" },
  define: {
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify(
      "http://localhost:3000/api/v1",
    ),
  },
});
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost:5173",
});
for (const key of [
  "window",
  "document",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLSelectElement",
  "MutationObserver",
  "Node",
  "Event",
  "MouseEvent",
])
  globalThis[key] = dom.window[key];
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
window.confirm = () => true;
createRequire(import.meta.url)(outfile);
