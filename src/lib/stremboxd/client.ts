import { safeFetch as fetch } from "@/lib/safe-fetch";
import { STREMBOXD_BASE } from "./config";
import {
  getCachedCatalog,
  getCachedManifest,
  getCachedMeta,
  setCachedCatalog,
  setCachedManifest,
  setCachedMeta,
} from "./cache";
import type { LetterboxdListRef, StremboxdCatalogResponse, StremboxdManifest, StremboxdMeta, StremboxdMetaResponse } from "./types";

// The catalogs that Stremboxd builds from a public Letterboxd profile: a user
// name is enough, and no password is ever asked for or sent.
//
//  - The addon protocol is served by `https://api.stremboxd.com`;
//    `https://stremboxd.com` only holds the configure page.
//  - The config segment is described in config.ts.
//  - Catalog `metas[]` are standard Stremio meta: `id` is an imdb `tt...`,
//    `imdbRating` is a string, `year` is a number. The film's page on
//    Letterboxd is in `meta.links` (category "Letterboxd").

export class StremboxdApiError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`Stremboxd HTTP ${status}: ${body.slice(0, 200)}`);
  }
}

export type CatalogPage = { metas: StremboxdMeta[]; hasMore: boolean };

const PAGE_SIZE = 100;

function manifestUrl(configSegment: string): string {
  return `${STREMBOXD_BASE}/${configSegment}/manifest.json`;
}

function catalogUrl(configSegment: string, catalogId: string, skip: number): string {
  const base = `${STREMBOXD_BASE}/${configSegment}/catalog/movie/${catalogId}`;
  return skip > 0 ? `${base}/skip=${skip}.json` : `${base}.json`;
}

function metaUrl(configSegment: string, imdbId: string): string {
  return `${STREMBOXD_BASE}/${configSegment}/meta/movie/${imdbId}.json`;
}

async function asJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new StremboxdApiError(res.status, body);
  }
  return (await res.json()) as T;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const headers = { "Content-Type": "application/json" };
  const url = `${STREMBOXD_BASE}${path}`;
  const bodyStr = JSON.stringify(body);
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers, body: bodyStr });
  } catch {
    const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
    res = await tauriFetch(url, { method: "POST", headers, body: bodyStr });
  }
  return asJson<T>(res);
}

export class StremboxdClient {
  constructor(private configSegment: string) {}

  async getManifest(): Promise<StremboxdManifest> {
    const key = this.configSegment;
    const cached = getCachedManifest<StremboxdManifest>(key);
    if (cached) return cached;
    const manifest = await asJson<StremboxdManifest>(await fetch(manifestUrl(key)));
    setCachedManifest(key, manifest);
    return manifest;
  }

  async getCatalog(catalogId: string, skip = 0): Promise<CatalogPage> {
    const key = `${this.configSegment}:${catalogId}:${skip}`;
    const cached = getCachedCatalog<CatalogPage>(key);
    if (cached) return cached;
    const { metas } = await asJson<StremboxdCatalogResponse>(
      await fetch(catalogUrl(this.configSegment, catalogId, skip)),
    );
    const page: CatalogPage = { metas, hasMore: metas.length >= PAGE_SIZE };
    setCachedCatalog(key, page);
    return page;
  }

  async getMeta(imdbId: string): Promise<StremboxdMeta | null> {
    const key = `${this.configSegment}:${imdbId}`;
    const cached = getCachedMeta<StremboxdMeta>(key);
    if (cached !== undefined) return cached;
    const { meta } = await asJson<StremboxdMetaResponse>(await fetch(metaUrl(this.configSegment, imdbId)));
    if (meta) setCachedMeta(key, meta);
    return meta ?? null;
  }
}

export async function fetchStremboxdManifest(configSegment: string): Promise<StremboxdManifest> {
  return new StremboxdClient(configSegment).getManifest();
}

export async function fetchStremboxdCatalog(
  configSegment: string,
  catalogId: string,
  skip = 0,
): Promise<CatalogPage> {
  return new StremboxdClient(configSegment).getCatalog(catalogId, skip);
}

export type LetterboxdReview = {
  text: string;
  author: string;
  authorUrl: string;
  avatar: string | null;
  rating: string | null;
  lang: string | null;
  date: string | null;
  url: string;
};

// Scrape reviews directly from letterboxd.com — bypasses Stremboxd's 2-review
// English-only limit. Returns up to 12 reviews with full text, author, avatar,
// rating stars, language, and date. Supports pagination via page parameter.
// Cloudflare-protected fetch helper — sends browser-like headers that
// harbor_fetch (Rust reqwest) uses to bypass Letterboxd's Cloudflare challenge.
// safeFetch already sends a good User-Agent via harbor_fetch, but we add
// Accept-Language and a Referer hint to improve pass-through.
async function fetchWithCloudflareBypass(url: string): Promise<Response> {
  const headers: Record<string, string> = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };
  try {
    const res = await fetch(url, { headers });
    return res;
  } catch (e) {
    console.warn("[Letterboxd] safeFetch failed, trying tauri plugin:", e);
    try {
      const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
      const res = await tauriFetch(url, { headers });
      return res;
    } catch (e2) {
      console.error("[Letterboxd] tauriFetch also failed:", e2);
      throw e2;
    }
  }
}

// Fetch reviews from the film's MAIN page (letterboxd.com/imdb/{imdbId}/) which
// is NOT Cloudflare-protected (returns 200), unlike /reviews/ which returns 403.
// The main page contains popular reviews in the same `article.production-viewing`
// structure as the reviews page.
export async function fetchLetterboxdReviewsDirect(
  imdbId: string,
  page = 1,
  _sortBy: "newest" | "popular" = "popular",
): Promise<{ reviews: LetterboxdReview[]; hasNext: boolean }> {
  console.log(`[Letterboxd] fetchReviewsDirect imdb=${imdbId} page=${page}`);

  // The IMDb redirect page IS the film's main page and returns 200.
  // It contains popular reviews inline. We only fetch page 1 from the main page.
  // For pagination we'd need /reviews/ which is 403'd, so we return all we got.
  const url = `https://letterboxd.com/imdb/${imdbId}/`;

  let html: string;
  let status = 0;
  try {
    const res = await fetchWithCloudflareBypass(url);
    status = res.status;
    if (!res.ok) {
      console.warn(`[Letterboxd] film page HTTP ${res.status}`);
      return { reviews: [], hasNext: false };
    }
    html = await res.text();
  } catch (e) {
    console.error("[Letterboxd] film page fetch error:", e);
    return { reviews: [], hasNext: false };
  }

  console.log(`[Letterboxd] film page status=${status}, html length=${html.length}`);

  // Cloudflare check
  if (html.includes("Just a moment...") || html.includes("__cf_chl_opt")) {
    console.warn("[Letterboxd] Cloudflare challenge detected");
    return { reviews: [], hasNext: false };
  }

  // Parse the film page — extract slug AND reviews from the same HTML
  const slugMatch = html.match(/letterboxd\.com\/film\/([^/"'?\s#]+)/);
  const slug = slugMatch ? slugMatch[1]! : null;

  // Parse reviews from the HTML using DOMParser
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Set base URL so relative hrefs resolve correctly
  const baseUrlEl = doc.querySelector("base");
  if (!baseUrlEl) {
    const baseTag = doc.createElement("base");
    baseTag.href = "https://letterboxd.com";
    doc.head.appendChild(baseTag);
  }
  const articles = doc.querySelectorAll("article.production-viewing");
  console.log(`[Letterboxd] found ${articles.length} articles on film page (slug=${slug})`);

  const reviews: LetterboxdReview[] = [];
  const reviewsPageUrl = slug ? `https://letterboxd.com/film/${slug}/reviews/` : url;

  for (const art of articles) {
    // Only parse articles that have a review body (some are just activity entries)
    const bodyEl = art.querySelector(".js-review-body") as HTMLElement | null;
    if (!bodyEl) continue;

    let text = bodyEl.textContent?.trim() ?? "";
    if (!text) continue;

    // If the review is hidden/truncated, the text is still in the element
    // (just visually hidden via CSS) — we use what's available
    const authorEl = art.querySelector(".displayname");
    const author = authorEl?.textContent?.trim() ?? "";
    const authorLink = art.querySelector("a.avatar") as HTMLAnchorElement | null;
    // Resolve relative URLs to absolute
    const authorPath = authorLink?.getAttribute("href") ?? "";
    const authorUrl = authorPath
      ? authorPath.startsWith("http")
        ? authorPath
        : `https://letterboxd.com${authorPath}`
      : "";
    const avatarImg = art.querySelector("a.avatar img") as HTMLImageElement | null;
    const avatarSrc = avatarImg?.getAttribute("src") ?? "";
    const avatar = avatarSrc
      ? avatarSrc.startsWith("http")
        ? avatarSrc
        : `https://letterboxd.com${avatarSrc}`
      : null;

    const ratingSvg = art.querySelector(".inline-rating svg") as SVGSVGElement | null;
    const rating = ratingSvg?.getAttribute("aria-label") ?? null;

    const lang = bodyEl.getAttribute("lang") ?? null;

    const dateEl = art.querySelector("time.timestamp") as HTMLElement | null;
    const date = dateEl?.getAttribute("datetime") ?? null;

    reviews.push({ text, author, authorUrl, avatar, rating, lang, date, url: reviewsPageUrl });
  }

  // The main page doesn't have pagination — all reviews are on one page
  console.log(`[Letterboxd] parsed ${reviews.length} reviews from film page`);
  return { reviews, hasNext: false };
}

// Fetch friends' reviews — uses letterboxd.com/{username}/friends/film/{slug}/reviews/
// which returns 200 (unlike /by/activity/ which is 403'd by Cloudflare).
// Requires the user's Letterboxd username + the film slug.
export async function fetchLetterboxdFriendsReviews(
  username: string,
  imdbId: string,
): Promise<LetterboxdReview[]> {
  // First resolve the film slug from the IMDb redirect page
  const url = `https://letterboxd.com/imdb/${imdbId}/`;
  let html: string;
  try {
    const res = await fetchWithCloudflareBypass(url);
    if (!res.ok) return [];
    html = await res.text();
  } catch {
    return [];
  }
  if (html.includes("Just a moment...") || html.includes("__cf_chl_opt")) return [];

  const slugMatch = html.match(/letterboxd\.com\/film\/([^/"'?\s#]+)/);
  const slug = slugMatch ? slugMatch[1]! : null;
  if (!slug) return [];

  // Now fetch friends reviews
  const friendsUrl = `https://letterboxd.com/${username}/friends/film/${slug}/reviews/`;
  let friendsHtml: string;
  try {
    const res = await fetchWithCloudflareBypass(friendsUrl);
    if (!res.ok) {
      console.warn(`[Letterboxd] friends reviews HTTP ${res.status}`);
      return [];
    }
    friendsHtml = await res.text();
  } catch (e) {
    console.error("[Letterboxd] friends reviews fetch error:", e);
    return [];
  }

  if (friendsHtml.includes("Just a moment...") || friendsHtml.includes("__cf_chl_opt")) {
    console.warn("[Letterboxd] Cloudflare on friends reviews");
    return [];
  }

  const doc = new DOMParser().parseFromString(friendsHtml, "text/html");
  const articles = doc.querySelectorAll("article.production-viewing");
  console.log(`[Letterboxd] found ${articles.length} friends reviews`);

  const reviews: LetterboxdReview[] = [];
  for (const art of articles) {
    const bodyEl = art.querySelector(".js-review-body") as HTMLElement | null;
    if (!bodyEl) continue;
    const text = bodyEl.textContent?.trim() ?? "";
    if (!text) continue;

    const authorEl = art.querySelector(".displayname");
    const author = authorEl?.textContent?.trim() ?? "";
    const authorLink = art.querySelector("a.avatar") as HTMLAnchorElement | null;
    const authorPath = authorLink?.getAttribute("href") ?? "";
    const authorUrl = authorPath
      ? authorPath.startsWith("http") ? authorPath : `https://letterboxd.com${authorPath}`
      : "";
    const avatarImg = art.querySelector("a.avatar img") as HTMLImageElement | null;
    const avatarSrc = avatarImg?.getAttribute("src") ?? "";
    const avatar = avatarSrc
      ? avatarSrc.startsWith("http") ? avatarSrc : `https://letterboxd.com${avatarSrc}`
      : null;
    const ratingSvg = art.querySelector(".inline-rating svg") as SVGSVGElement | null;
    const rating = ratingSvg?.getAttribute("aria-label") ?? null;
    const lang = bodyEl.getAttribute("lang") ?? null;
    const dateEl = art.querySelector("time.timestamp") as HTMLElement | null;
    const date = dateEl?.getAttribute("datetime") ?? null;

    reviews.push({ text, author, authorUrl, avatar, rating, lang, date, url: friendsUrl });
  }

  console.log(`[Letterboxd] parsed ${reviews.length} friends reviews`);
  return reviews;
}

export type ManifestValidation =
  | { ok: true; catalogs: number; hasWatchlist: boolean }
  | { ok: false; reason: "network" | "invalid" | "no-catalogs"; message: string };

export async function validateStremboxdConfig(
  configSegment: string,
  expectWatchlist: boolean,
): Promise<ManifestValidation> {
  try {
    const manifest = await asJson<StremboxdManifest>(await fetch(manifestUrl(configSegment)));
    if (manifest.id !== "community.stremboxd") {
      return { ok: false, reason: "invalid", message: "Unexpected manifest from Stremboxd." };
    }
    if (!Array.isArray(manifest.catalogs) || manifest.catalogs.length === 0) {
      return { ok: false, reason: "no-catalogs", message: "No catalogs returned for this configuration." };
    }
    const hasWatchlist = manifest.catalogs.some((c) => c.id === "letterboxd-watchlist");
    if (expectWatchlist && !hasWatchlist) {
      return {
        ok: false,
        reason: "invalid",
        message: "Letterboxd did not return a watchlist for this username. Check the username is correct and public.",
      };
    }
    return { ok: true, catalogs: manifest.catalogs.length, hasWatchlist };
  } catch (e) {
    if (e instanceof StremboxdApiError) {
      return { ok: false, reason: "invalid", message: e.status === 400 ? "Invalid configuration." : `Stremboxd error (${e.status}).` };
    }
    return { ok: false, reason: "network", message: "Could not reach Stremboxd. Check your connection." };
  }
}

export async function resolveLetterboxdListPublic(url: string): Promise<LetterboxdListRef> {
  return postJson<LetterboxdListRef>("/auth/resolve-list-public", { url });
}
