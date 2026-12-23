import { lazy, useState, type ComponentType } from "react";
import { whenIdle } from "@/lib/when-idle";

/**
 * `React.lazy` for a whole screen. React shows the fallback even when the code
 * arrived long ago, and then waits 300 ms before it swaps the screen in: every
 * first visit felt slow. A screen whose code is here already is drawn at once.
 */
export function lazyView<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let here: ComponentType<P> | null = null;
  const get = async () => ({ default: (here ??= await load()) });
  const Waiting = lazy(get);
  loaders.push(get);
  return function LazyView(props: P) {
    // chosen once: changing it later would start the screen over
    const [View] = useState<ComponentType<P>>(() => here ?? Waiting);
    return <View {...props} />;
  };
}

const loaders: Array<() => Promise<unknown>> = [];

/** Code that is not a screen but should be here before it is asked for. */
export function alsoWhenIdle(load: () => Promise<unknown>): void {
  loaders.push(load);
}

/** Fetch the code of every screen, one at a time, whenever nothing else is going on. */
export function loadViewsWhenIdle(): () => void {
  let stopped = false;
  const wait = () => new Promise<void>((ok) => whenIdle(ok, 4000));
  void (async () => {
    for (const load of loaders) {
      await wait();
      if (stopped) return;
      await load().catch(() => {});
    }
  })();
  return () => void (stopped = true);
}
