/** The whole of a text that had to be shortened, under the mouse. */
const SHORTENED = ".truncate, [class*='line-clamp-'], .fit-text";

export function installFullNames(): void {
  document.addEventListener(
    "pointerover",
    (e) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(SHORTENED) : null;
      if (!el || (el.title && !el.dataset.fullName) || el.closest("[data-names-itself]")) return;
      const hidden = el.classList.contains("fit-text")
        ? el.hasAttribute("data-cut")
        : el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2;
      const full = hidden ? (el.textContent ?? "").trim() : "";
      if (full) el.dataset.fullName = "1";
      if (el.dataset.fullName) el.title = full;
    },
    { passive: true },
  );
}
