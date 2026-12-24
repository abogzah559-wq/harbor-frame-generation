import { useEffect, useState } from "react";
import { measured } from "./anime-art/measure";
import { isTmdbPicture, tmdbSized } from "./image-cache/tmdb-size";

/** Narrower than this part of where it is drawn, a picture looks soft. */
const LEAST = 0.75;
/** After this the title's picture is taken and stays. */
const WAIT_MS = 2000;

/** The same episode's picture at 1280 pixels, from the hosts that have it so. */
export function largeStill(url: string): string {
  if (isTmdbPicture(url)) return tmdbSized(url, "w1280");
  return url.replace(/^(https:\/\/episodes\.metahub\.space\/.+\/)w\d+(\.jpg)$/, "$1w1280$2");
}

const widths = new Map<string, number>();

async function widthOf(url: string): Promise<number> {
  const known = widths.get(url);
  if (known !== undefined) return known;
  const [found] = await measured(url);
  widths.set(url, found?.width ?? 0);
  return found?.width ?? 0;
}

/** The picture of an episode where it is sharp at `pixels` across, "" where it is
 *  not or there is none, null until that is known. Many are only 145 or 400
 *  pixels wide. */
export function useSharpStill(still: string | undefined, pixels: number): string | null {
  const url = still && pixels ? largeStill(still) : "";
  const [found, setFound] = useState<{ of: string; use: boolean } | null>(null);
  useEffect(() => {
    if (!url) return;
    let open = true;
    const decide = (use: boolean) => {
      if (open) setFound({ of: url, use });
      open = false;
    };
    const timer = window.setTimeout(() => decide(false), WAIT_MS);
    widthOf(url).then((w) => decide(w >= pixels * LEAST), () => decide(false));
    return () => {
      open = false;
      window.clearTimeout(timer);
    };
  }, [url, pixels]);
  if (!still) return "";
  if (!url || found?.of !== url) return null;
  return found.use ? url : "";
}
