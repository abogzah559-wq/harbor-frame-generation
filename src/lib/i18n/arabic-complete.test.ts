import ts from "typescript";
import { describe, expect, it } from "vitest";
import ar from "./locales/ar";
import arNames from "./locales/ar-names";

const FILES = import.meta.glob<string>(["../../**/*.{ts,tsx}", "!**/locales/**", "!**/__fixtures__/**", "!**/*.test.ts"], { query: "?raw", import: "default", eager: true });

/** Written in Latin letters in Arabic too: names of services, formats and things to type or run. */
const LATIN = new Set([
  "AIOStatus", "Anime4K", "CAS", "Cloudflare", "DHT", "DVD", "ElegantFin", "Esc", "FSR", "GPU 0", "GPU 1", "GPU 2", "Groq", "HDR", "HLS",
  "Jina Reader", "LCD", "MAL", "NIS", "OLED", "OpenRouter", "REMUX", "RTX Video HDR", "TMDB", "TVDB", "WEB-DL", "UTF-8", "HTML · CSS · JS", "Workers Scripts: Edit", "Account: Read", "GET /health", "GET /r/<code>", "wrangler deploy", "src-tauri/relay/worker.js",
]);

/** Shown to nobody watching: the memory meter for developers. */
const DEVELOPER_FILES = /components\/memory-hud\.tsx$/;

const isExample = (s: string) =>
  /https?:|wss?:|\/\/|\.\.\.|…|manifest\.json|^[\w.-]+\.(?:css|js|toml|json|dev|net|com|org|io|app|tv|me|ai|cc)\b\S*$|^\.?[a-z][\w-]*$|^\/|^Dune[.:]|^urn:|^[A-Z]{4}\d+$|^\d+:|^&\w+;$|^\W*$/.test(s);

const isEnglish = (s: string) => /[A-Za-z]{3,}/.test(s) && !/[\u0600-\u06ff]/.test(s) && !LATIN.has(s) && !isExample(s);

const decode = (s: string) =>
  s.replace(/&apos;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&[lr]arr;/g, "");

type Found = { keys: string[]; markup: string[] };

function scan(): Found {
  const found: Found = { keys: [], markup: [] };
  for (const [file, code] of Object.entries(FILES)) {
    if (DEVELOPER_FILES.test(file)) continue;
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const at = (n: ts.Node) => `${file}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;

    const key = (e: ts.Node): void => {
      if (ts.isStringLiteralLike(e)) {
        if (isEnglish(e.text) && ar[e.text] === undefined && arNames[e.text] === undefined) found.keys.push(`${at(e)}  ${e.text}`);
      } else if (ts.isConditionalExpression(e)) {
        key(e.whenTrue);
        key(e.whenFalse);
      } else if (ts.isBinaryExpression(e)) {
        key(e.left);
        key(e.right);
      }
    };
    // Text straight in the markup stays English: it belongs in t(). What goes to
    // a component of our own is put through t() there, so it only needs its Arabic.
    const markup = (n: ts.Node, raw: string, passedOn = false) => {
      const text = decode(raw).replace(/\s+/g, " ").trim();
      if (isEnglish(text) && (passedOn ? ar[text] === undefined : ar[text] !== text)) found.markup.push(`${at(n)}  ${text}`);
    };

    const walk = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && /^(?:t|tr|uiText|translate)$/.test(n.expression.getText().split(".").pop() ?? "") && n.arguments[0]) key(n.arguments[0]);
      else if (ts.isCallExpression(n) && n.expression.getText() === "titled") n.arguments.forEach(key);
      else if (ts.isPropertyAssignment(n) && (file.endsWith("x") ? /^(?:kicker|blurb|message|subtitle|hint|tooltip|sub|desc|description|label|title)$/ : /^(?:kicker|blurb)$/).test(n.name.getText())) key(n.initializer);
      else if (ts.isJsxText(n)) {
        const inside = ts.isJsxElement(n.parent) ? n.parent.openingElement : null;
        // data-no-translate: a button of another website, named as it is written there
        const asIs = !!inside && (/^(?:code|pre|style)$/.test(inside.tagName.getText()) || /\bdata-no-translate\b/.test(inside.attributes.getText()));
        if (!asIs) markup(n, n.text);
      } else if (ts.isJsxAttribute(n) && /^(?:placeholder|title|aria-label|label|alt|subtitle|description|hint|tooltip|eyebrow|blurb|message|sub|body|text|note|caption|heading)$/.test(n.name.getText())) {
        if (n.initializer && ts.isStringLiteral(n.initializer)) markup(n, n.initializer.text, /^[A-Z]/.test(n.parent.parent.tagName.getText()));
      }
      ts.forEachChild(n, walk);
    };
    walk(source);
  }
  return found;
}

describe("the interface is Arabic", () => {
  const found = scan();

  it("reads the whole app", () => {
    expect(Object.keys(FILES).length).toBeGreaterThan(800);
  });

  it("has an Arabic entry for every t() key", () => {
    expect(found.keys).toEqual([]);
  });

  it("has an Arabic entry for every sentence, label and tooltip in the markup", () => {
    expect(found.markup).toEqual([]);
  });

  it("keeps the variables of a key in its Arabic text", () => {
    const lost: string[] = [];
    for (const [key, text] of [...Object.entries(ar), ...Object.entries(arNames)]) {
      const names = (s: string) => new Set([...s.matchAll(/\{(\w+)(?:\||\})/g)].map((m) => m[1]));
      const given = names(key);
      for (const name of names(text)) if (given.size > 0 && !given.has(name)) lost.push(`${key} → {${name}}`);
    }
    expect(lost).toEqual([]);
  });
});
