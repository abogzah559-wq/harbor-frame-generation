/**
 * A check for developers: Arabic for text written straight into the markup.
 *
 * Text belongs in t(), so it is Arabic from the first frame and costs nothing
 * later. This runs in development only and names in the console what was
 * forgotten: each English text node, placeholder, tooltip and aria-label that
 * has an Arabic entry in the dictionary is swapped in place.
 *
 * Names given by others (films, people, channels, profiles) carry
 * `data-no-translate`: a film called "Home" is not a menu item.
 */
import ar from "./locales/ar";
import { getUiLanguage } from "./store";

const ATTRS = ["placeholder", "title", "aria-label"] as const;

function lookup(raw: string): string | null {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text || !/[A-Za-z]/.test(text)) return null;
  const hit = ar[text];
  if (!hit || hit === text) return null;
  console.warn("[i18n] no t() around:", text);
  const lead = raw.match(/^\s*/)?.[0] ?? "";
  const trail = raw.match(/\s*$/)?.[0] ?? "";
  return lead + hit + trail;
}

function translateLabels(el: Element) {
  if (el.closest("[data-no-translate]")) return;
  for (const a of ATTRS) {
    const next = lookup(el.getAttribute(a) ?? "");
    if (next != null) el.setAttribute(a, next);
  }
}

function translateNode(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    if (!parent || parent.closest("code, pre, textarea, [data-no-translate]")) return;
    const next = lookup(node.nodeValue ?? "");
    if (next != null) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  translateLabels(el);
  if (el.matches("code, pre, textarea, [data-no-translate]")) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) translateNode(n);
    else translateLabels(n as Element);
    n = walker.nextNode();
  }
}

/** Keeps `root` translated while the UI language is Arabic. Returns a stop function. */
export function keepTranslated(root: HTMLElement): () => void {
  if (getUiLanguage() !== "ar") return () => {};
  translateNode(root);
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") translateNode(m.target);
      else if (m.type === "attributes") translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  return () => mo.disconnect();
}
