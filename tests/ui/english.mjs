// Text of the interface that has an Arabic entry and is still drawn in English.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const esbuild = createRequire(require.resolve("vite"))("esbuild");
const root = fileURLToPath(new URL("../../", import.meta.url));

const { outputFiles } = await esbuild.build({
  stdin: { contents: `import ar from "./src/lib/i18n/locales/ar"; export default ar`, resolveDir: root, loader: "ts" },
  bundle: true, write: false, format: "esm", logLevel: "error",
});
const ar = (await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`)).default;
/** The Arabic of the interface by its English. */
export const ARABIC = ar;
const KEYS = Object.keys(ar).filter((k) => ar[k] !== k && /[A-Za-z]/.test(k));

/** What a page shows in English although its Arabic exists. */
export const leftInEnglish = (page) =>
  page.evaluate((keys) => {
    const known = new Set(keys);
    const out = new Set();
    const look = (raw, el) => {
      const text = raw?.replace(/\s+/g, " ").trim();
      if (text && known.has(text) && !el.closest("[data-no-translate], code, pre, textarea, style, script")) out.add(text);
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) look(n.nodeValue, n.parentElement);
    for (const el of document.querySelectorAll("[placeholder], [title], [aria-label]")) for (const a of ["placeholder", "title", "aria-label"]) look(el.getAttribute(a), el);
    return [...out];
  }, KEYS);
