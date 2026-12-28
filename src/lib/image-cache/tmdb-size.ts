const SIZE = /(image\.tmdb\.org\/t\/p\/)[^/]+\//;

/** The same TMDB picture at another size; other addresses are left alone. */
export function tmdbSized(url: string, size: string): string {
  return url.replace(SIZE, `$1${size}/`);
}

export function isTmdbPicture(url: string): boolean {
  return SIZE.test(url);
}

/** The copies that hosts have of a cover, by the word in the address, with the width in
 *  pixels of the card that each fills: those of AniList and Kitsu are not as tall for their
 *  width as a card is (230 x 325), and may be drawn a fiftieth larger than they are. The first is there in no time, the last is the largest a card is given. */
const COPIES: Array<{ at: RegExp; sizes: Record<string, number> }> = [
  { at: /(\/\/s4\.anilist\.co\/.*\/cover\/)(\w+)(\/)/, sizes: { small: 96, medium: 222, large: 444 } },
  { at: /(\/\/media\.kitsu\.app\/\w+\/poster_images\/\d+\/)(\w+)(\.jpg)/, sizes: { tiny: 106, small: 274, medium: 377, large: 531 } },
  { at: /(\/\/images\.metahub\.space\/poster\/)(\w+)(\/)/, sizes: { small: 300, medium: 500 } },
  { at: /(image\.tmdb\.org\/t\/p\/)(w\d+)(\/)/, sizes: { w92: 92, w154: 154, w342: 342, w500: 500 } },
];

/** The address of a title's cover in the smallest copy its host has that is not visibly
 *  enlarged at `pixels` across. The same limit as for a picture that is here: or else a card
 *  asks for a copy that it then finds too small. */
export function cardSized(url: string, pixels: number): string {
  for (const { at, sizes } of COPIES) {
    const own = sizes[at.exec(url)?.[2] ?? ""];
    if (!own) continue;
    const size = Object.keys(sizes).find((s) => sizes[s] <= own && fills(sizes[s], pixels));
    return size ? url.replace(at, `$1${size}$3`) : url;
  }
  return url;
}

/** The small copies of wide pictures, 200 to 640 pixels across. TMDB has none that is
 *  smaller than this. */
const SMALL_WIDE: Array<[RegExp, string]> = [
  [/(image\.tmdb\.org\/t\/p\/)(?:w780|w1280|w1920|original)\//, "$1w300/"],
  [/(\/\/images\.metahub\.space\/background\/)(?:medium|big)\//, "$1small/"],
  [/(\/\/assets\.fanart\.tv\/)fanart\//, "$1preview/"],
  [/(\/\/artworks\.thetvdb\.com\/banners\/.*\/backgrounds\/\w+)(?<!_t)\.jpg$/, "$1_t.jpg"],
];

/** 100 KB to 1 MB, on a host that has a small copy of it. */
export const isWide = (url: string): boolean => SMALL_WIDE.some(([wide]) => wide.test(url)) && !url.includes("/w780/");

/** A copy of 10 to 30 KB, to have something to show while the picture is on its way. */
export function earlyCopy(url: string): string | undefined {
  for (const [wide, small] of SMALL_WIDE) if (wide.test(url)) return url.replace(wide, small);
  for (const { at, sizes } of COPIES) {
    const own = sizes[at.exec(url)?.[2] ?? ""];
    const [first] = Object.keys(sizes);
    if (own) return own > sizes[first] ? url.replace(at, `$1${first}$3`) : undefined;
  }
  return undefined;
}

/** Whether a picture this wide is sharp there. A few pixels cannot be seen. */
export const fills = (width: number, pixels: number): boolean => width >= pixels * 0.98;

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
