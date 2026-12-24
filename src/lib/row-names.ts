/**
 * The names of rows in Arabic. Harbor's own are in the dictionary; add-ons name
 * theirs in English, in a few words that keep coming back ("Popular Movies",
 * "RT: Fresh TV Shows"). Those are put together here. What is left is translated
 * once and kept, like the names of episodes.
 */
import { useEffect, useState } from "react";
import { hasArabic, keptArabic, translateOnce } from "@/lib/arabic-text";
import { getUiLanguage, t, useUiLanguage } from "@/lib/i18n";

type Kind = { name: string; the: string; he?: boolean };
const film: Kind = { name: "أفلام", the: "الأفلام" };
const series: Kind = { name: "مسلسلات", the: "المسلسلات" };
const KINDS: Array<[RegExp, Kind]> = [
  [/^(?:movies?|films?)$/, film],
  [/^(?:tv )?(?:series|shows?)$|^tv$/, series],
  [/^anime(?: series| shows?)?$/, { name: "أنمي", the: "الأنمي", he: true }],
  [/^anime (?:movies?|films?)$/, { name: "أفلام أنمي", the: "أفلام الأنمي" }],
  [/^documentar(?:y|ies)$/, { name: "وثائقيات", the: "الوثائقيات" }],
  [/^(?:movies|films) (?:and|&) (?:tv )?(?:series|shows)$/, { name: "أفلام ومسلسلات", the: "الأفلام والمسلسلات" }],
];

/** What is said about them: before "|" of films and series, after it of anime,
 *  which is a "he". */
const SAID: Record<string, string> = {
  popular: "{x} شائعة|{x} شائع",
  "most popular": "{the} الأكثر شعبية",
  trending: "{x} رائجة|{x} رائج",
  "top rated": "أعلى {the} تقييمًا",
  "highest rated": "أعلى {the} تقييمًا",
  "best rated": "أعلى {the} تقييمًا",
  top: "أفضل {the}",
  best: "أفضل {the}",
  new: "{x} جديدة|{x} جديد",
  latest: "أحدث {the}",
  recent: "أحدث {the}",
  "newly released": "أحدث {the}",
  featured: "{x} مختارة|{x} مختار",
  recommended: "{x} مقترحة لك|{x} مقترح لك",
  upcoming: "{x} قادمة|{x} قادم",
  "most watched": "{the} الأكثر مشاهدة",
  "most anticipated": "{the} الأكثر ترقبًا",
  anticipated: "{the} الأكثر ترقبًا",
  fresh: "{x} أعجبت النقّاد|{x} أعجب النقّاد",
  "certified fresh": "{x} أجمع عليها النقّاد|{x} أجمع عليه النقّاد",
  "award winning": "{x} حاصدة للجوائز|{x} حاصد للجوائز",
  classic: "{x} كلاسيكية|{x} كلاسيكي",
  korean: "{x} كورية",
  turkish: "{x} تركية",
  arabic: "{x} عربية",
  indian: "{x} هندية",
};

const WHOLE: Record<string, string> = {
  popular: "شائع",
  trending: "رائج",
  "trending now": "الرائج الآن",
  "trending today": "الرائج اليوم",
  "trending this week": "الرائج هذا الأسبوع",
  "top rated": "الأعلى تقييمًا",
  latest: "الأحدث",
  "latest releases": "أحدث الإصدارات",
  "new releases": "إصدارات جديدة",
  "digital releases": "إصدارات رقمية",
  "latest digital releases": "أحدث الإصدارات الرقمية",
  "coming soon": "قريبًا",
  "now playing": "في دور العرض الآن",
  "airing today": "يُعرض اليوم",
  "on the air": "تُعرض حاليًا",
  "box office": "شبّاك التذاكر",
  "top 10 box office": "أفضل 10 في شبّاك التذاكر",
  "just added": "أُضيف حديثًا",
  "recently added": "أُضيف حديثًا",
  recommendations: "مقترحات لك",
  "recommended for you": "مقترحات لك",
  "continue watching": "متابعة المشاهدة",
  watchlist: "قائمة المشاهدة",
  collections: "السلاسل",
  "marathons & sagas": "ماراثونات وسلاسل طويلة",
  "marathons and sagas": "ماراثونات وسلاسل طويلة",
  "critics choice": "اختيار النقّاد",
  "award winners": "حاصدة الجوائز",
  "oscar winners": "الفائزة بالأوسكار",
};

const FROM: Array<[RegExp, string]> = [
  [/^(?:rt|rotten tomatoes)$/, "روتن توميتوز"],
  [/^(?:imdb|tmdb|trakt|mdblist|letterboxd|mal|anilist|kitsu|simkl)$/, ""],
];

/** The Arabic name put together from known words, or null. */
export function composeRowName(name: string): string | null {
  const text = name.trim().replace(/\s+/g, " ");
  const key = text.toLowerCase().replace(/[’']/g, "");
  if (Object.hasOwn(WHOLE, key)) return WHOLE[key];
  const source = text.match(/^([\p{L} ]{2,20})\s*[:|-]\s+(.+)$/u);
  if (source) {
    const from = FROM.find(([rx]) => rx.test(source[1].trim().toLowerCase()));
    const rest = from && composeRowName(source[2]);
    if (rest) return `${from[1] || source[1].trim()}: ${rest}`;
  }
  const kind = KINDS.find(([rx]) => rx.test(key));
  if (kind) return kind[1].the;
  for (const [said, arabic] of Object.entries(SAID)) {
    if (!key.startsWith(`${said} `)) continue;
    const of = KINDS.find(([rx]) => rx.test(key.slice(said.length + 1)));
    if (!of) continue;
    const [she, he = she] = arabic.split("|");
    return (of[1].he ? he : she).replace("{x}", of[1].name).replace("{the}", of[1].the);
  }
  return null;
}

function known(name: string): string | null {
  const own = t(name);
  if (getUiLanguage() === "en") return own;
  if (own !== name || hasArabic(name) || !/\p{L}{2}/u.test(name)) return own;
  const parts = name.split(" · ");
  const said = parts.length > 1 ? parts.map(known) : [];
  if (said.length > 0 && said.every(Boolean)) return said.join(" · ");
  return composeRowName(name) ?? keptArabic(name) ?? null;
}

/** The same with what is known now, for the page a row opens. */
export function rowNameNow(name: string, typed = false): string {
  return typed ? name : (known(name) ?? name);
}

/** An unnamed row is better than one that changes its name, but not for longer than this. */
const WAIT_MS = 2500;

/** The name to show; "" while its translation is on the way. `typed`: the user's own words stay. */
export function useRowName(name: string, typed = false): string {
  useUiLanguage();
  const [, bump] = useState(0);
  const [late, setLate] = useState(false);
  const found = typed ? name : known(name);
  const missing = found == null;
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    const timer = window.setTimeout(() => setLate(true), WAIT_MS);
    void translateOnce(name).then(() => alive && bump((n) => n + 1));
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [name, missing]);
  return found ?? (late ? name : "");
}
