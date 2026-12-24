import { safeFetch as fetch } from "@/lib/safe-fetch";

// Reviews as anyone can read them on letterboxd.com, without signing in.
// The film's own page and the page of a member's friends can be read; the pages
// that list all reviews answer 403, so there is no second page of either.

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

const SITE = "https://letterboxd.com";

/** The page's HTML, or null when it cannot be had. */
async function readPage(path: string): Promise<string | null> {
  const url = `${SITE}${path}`;
  const headers = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };
  try {
    const res = await fetch(url, { headers }).catch(async () => {
      const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
      return tauriFetch(url, { headers });
    });
    if (!res.ok) {
      console.warn(`[Letterboxd] HTTP ${res.status}`);
      return null;
    }
    const html = await res.text();
    if (html.includes("Just a moment...") || html.includes("__cf_chl_opt")) {
      console.warn("[Letterboxd] the site asked for a check that only a browser passes");
      return null;
    }
    return html;
  } catch (e) {
    console.warn("[Letterboxd] could not be reached:", e);
    return null;
  }
}

const absolute = (address: string) => (!address || address.startsWith("http") ? address : `${SITE}${address}`);

function parseReviews(html: string, url: string): LetterboxdReview[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const reviews: LetterboxdReview[] = [];
  for (const art of doc.querySelectorAll("article.production-viewing")) {
    // Entries without a text only say that somebody saw the film
    const body = art.querySelector(".js-review-body");
    const text = body?.textContent?.trim();
    if (!body || !text) continue;
    reviews.push({
      text,
      author: art.querySelector(".displayname")?.textContent?.trim() ?? "",
      authorUrl: absolute(art.querySelector("a.avatar")?.getAttribute("href") ?? ""),
      avatar: absolute(art.querySelector("a.avatar img")?.getAttribute("src") ?? "") || null,
      rating: art.querySelector(".inline-rating svg")?.getAttribute("aria-label") ?? null,
      lang: body.getAttribute("lang"),
      date: art.querySelector("time.timestamp")?.getAttribute("datetime") ?? null,
      url,
    });
  }
  return reviews;
}

/** `slug`: the film's name in the address of its page. */
export async function fetchLetterboxdReviews(imdbId: string): Promise<{ reviews: LetterboxdReview[]; slug: string | null }> {
  const path = `/imdb/${imdbId}/`;
  const html = await readPage(path);
  if (html === null) return { reviews: [], slug: null };
  const slug = html.match(/letterboxd\.com\/film\/([^/"'?\s#]+)/)?.[1] ?? null;
  return { reviews: parseReviews(html, slug ? `${SITE}/film/${slug}/reviews/` : `${SITE}${path}`), slug };
}

export async function fetchLetterboxdFriendsReviews(username: string, slug: string): Promise<LetterboxdReview[]> {
  const path = `/${encodeURIComponent(username)}/friends/film/${slug}/reviews/`;
  const html = await readPage(path);
  return html === null ? [] : parseReviews(html, `${SITE}${path}`);
}

/** The user name in what was typed: a name, @name or the address of a profile.
 *  Null while it is none of these, such as an address that is not finished. */
export function letterboxdName(typed: string): string | null {
  const text = typed.trim();
  if (!text) return "";
  return text.match(/^(?:@|(?:https?:\/\/)?(?:www\.)?letterboxd\.com\/)?(\w+)(?:[/?#].*)?$/i)?.[1] ?? null;
}
