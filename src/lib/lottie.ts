import type { AnimationConfigWithData, AnimationItem } from "lottie-web";
import { alsoWhenIdle } from "@/lib/lazy-view";

type Player = typeof import("lottie-web").default;

/** Large, and only waiting screens draw with it: fetched when first needed or when nothing else is going on. */
let player: Player | null = null;
const get = async () => (player ??= (await import("lottie-web/build/player/lottie_svg")).default as Player);
alsoWhenIdle(get);

/** Plays an animation in `container`; `started` gets it as soon as it exists. Returns how to end it. */
export function playLottie(
  options: Omit<AnimationConfigWithData<"svg">, "renderer">,
  started?: (anim: AnimationItem) => void,
): () => void {
  let anim: AnimationItem | null = null;
  let ended = false;
  const start = (p: Player) => {
    if (ended) return;
    anim = p.loadAnimation({ loop: true, autoplay: true, ...options, renderer: "svg" });
    started?.(anim);
  };
  if (player) start(player);
  else void get().then(start, () => {});
  return () => {
    ended = true;
    anim?.destroy();
  };
}
