/**
 * What the app offers, read from its source: settings with their defaults,
 * keyboard shortcuts, pages, and the commands the interface can call.
 *
 *   node tests/inventory/collect.mjs [source folder] > list.json
 *
 * `boost-13.json` is that list for release boost-13. The test next to it
 * fails when anything on it is gone, so nothing disappears by accident.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ts = createRequire(import.meta.url)("typescript");

function source(root, file) {
  return ts.createSourceFile(file, fs.readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true);
}

function find(node, test) {
  if (test(node)) return node;
  return ts.forEachChild(node, (n) => find(n, test));
}

const plain = (n) => n.getText().replace(/\s+/g, " ");
const keyOf = (n) => n.name.getText().replace(/^["']|["']$/g, "");

function typeOf(file, name) {
  return find(file, (n) => ts.isTypeAliasDeclaration(n) && n.name.text === name).type;
}

function valueOf(file, name) {
  let v = find(file, (n) => ts.isVariableDeclaration(n) && n.name.getText() === name).initializer;
  while (ts.isAsExpression(v) || ts.isSatisfiesExpression(v)) v = v.expression;
  return v;
}

export function collect(root) {
  const settings = {};
  const defaults = valueOf(source(root, "src/lib/settings/defaults.ts"), "DEFAULT");
  const given = new Map(defaults.properties.filter((p) => p.name).map((p) => [keyOf(p), ts.isPropertyAssignment(p) ? plain(p.initializer) : plain(p)]));
  for (const m of typeOf(source(root, "src/lib/settings/types.ts"), "Settings").members) {
    settings[keyOf(m)] = given.get(keyOf(m)) ?? null;
  }

  const hotkeys = {};
  for (const h of valueOf(source(root, "src/lib/hotkeys.ts"), "HOTKEYS").elements) {
    const field = (k) => h.properties.find((p) => keyOf(p) === k)?.initializer;
    hotkeys[field("id").text] = plain(find(h, (n) => ts.isPropertyAssignment(n) && /^default/.test(keyOf(n))).initializer);
  }

  const views = typeOf(source(root, "src/lib/view.tsx"), "View").types.map((t) => t.literal.text);

  const lib = fs.readFileSync(path.join(root, "src-tauri/src/lib.rs"), "utf8");
  const at = lib.indexOf("generate_handler![");
  const commands = lib
    .slice(at + "generate_handler![".length, lib.indexOf("])", at))
    .replace(/\/\/.*|#\[[^\]]*\]/g, "")
    .split(",")
    .map((c) => c.trim().split("::").pop())
    .filter(Boolean)
    .sort();

  return { settings, hotkeys, views, commands };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(collect(process.argv[2] ?? "."), null, 1));
}
