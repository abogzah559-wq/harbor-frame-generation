const SIZE = /(image\.tmdb\.org\/t\/p\/)[^/]+\//;

/** The same TMDB picture at another size; other addresses are left alone. */
export function tmdbSized(url: string, size: string): string {
  return url.replace(SIZE, `$1${size}/`);
}

export function isTmdbPicture(url: string): boolean {
  return SIZE.test(url);
}

/** Banner width for a window that is `pixels` wide on screen: never more than
 *  it can show. Without "full quality" it is always the light one. */
export function bannerSize(pixels: number, fullQuality: boolean): "w1280" | "w1920" | "original" {
  if (!fullQuality || pixels <= 1280) return "w1280";
  return pixels <= 1920 ? "w1920" : "original";
}

/** Screen pixels across the window, with the interface size and Windows scaling. */
export function windowPixels(): number {
  return Math.round(window.innerWidth * window.devicePixelRatio);
}
