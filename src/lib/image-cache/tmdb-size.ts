const SIZE = /(image\.tmdb\.org\/t\/p\/)[^/]+\//;

/** The same TMDB picture at another size; other addresses are left alone. */
export function tmdbSized(url: string, size: string): string {
  return url.replace(SIZE, `$1${size}/`);
}

export function isTmdbPicture(url: string): boolean {
  return SIZE.test(url);
}

/** A tile or card with a wide picture is up to 520 pixels wide, at Windows' 150 %
 *  almost 800; the pictures come at up to 3840. */
const TILE = { tmdb: "w780", pixels: 960 };

/** The address of a copy for tiles and cards. TMDB has one; of other hosts' a
 *  narrower one is kept on disk, under this name (`widthOfCopy`), so that it does
 *  not take the place of the whole picture. */
export function tileSized(url: string): string {
  if (isTmdbPicture(url)) return tmdbSized(url, TILE.tmdb);
  return url.startsWith("https://") ? `${url}#w=${TILE.pixels}` : url;
}

/** The width such a copy is kept at. */
export function widthOfCopy(url: string): number | undefined {
  return Number(url.match(/#w=(\d+)$/)?.[1]) || undefined;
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
