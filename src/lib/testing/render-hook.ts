/** Runs a hook for a test, without a page. */
import { act, createElement } from "react";
import type { Root } from "react-dom/client";

type Listeners = { addEventListener: () => void; removeEventListener: () => void };
const deaf: Listeners = { addEventListener: () => {}, removeEventListener: () => {} };

/** `rerender` waits for what the hook started, as far as it needs no timer. */
export async function renderHook<P, R>(hook: (props: P) => R, props: P) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // Timers are looked up when they are used: a test may replace them later.
  (globalThis as { window?: unknown }).window ??= Object.assign(new EventTarget(), {
    HTMLIFrameElement: class {},
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id: number) => clearTimeout(id),
    setInterval: (f: () => void, ms?: number) => setInterval(f, ms),
    clearInterval: (id: number) => clearInterval(id),
  });
  const { createRoot } = await import("react-dom/client");
  const page = { nodeType: 9, ...deaf };
  const root: Root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: page, ...deaf } as unknown as Element);
  const result = {} as { current: R };
  const Probe = (p: { props: P }) => {
    result.current = hook(p.props);
    return null;
  };
  const rerender = (next: P) => act(async () => root.render(createElement(Probe, { props: next })));
  await rerender(props);
  return { result, rerender, act: (f: () => unknown) => act(async () => void (await f())), unmount: () => act(async () => root.unmount()) };
}
