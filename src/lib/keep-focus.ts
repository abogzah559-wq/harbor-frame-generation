const STOPS = "a[href], button, input, select, textarea, summary, iframe, [tabindex]";

const shown = (el: HTMLElement) => !el.closest("[inert]") && el.checkVisibility({ visibilityProperty: true });

/** While a dialog is open Tab goes round inside it: the page behind it is not to be used. */
export function keepFocusInDialogs(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
    const dialog = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter(shown).at(-1);
    if (!dialog) return;
    const stops = [...dialog.querySelectorAll<HTMLElement>(STOPS)].filter(
      (el) => el.tabIndex >= 0 && !el.matches(":disabled") && shown(el),
    );
    const [first, last] = e.shiftKey ? [stops.at(-1), stops[0]] : [stops[0], stops.at(-1)];
    const now = document.activeElement;
    if (!first || (dialog.contains(now) && now !== last && now !== dialog)) return;
    e.preventDefault();
    first.focus();
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
