import type { AwardSourceId } from "@/lib/anime-awards";
import { animeNameById } from "@/lib/anime-names";
import type { AwardType } from "@/lib/providers/wikidata";
import { AWARD_WINNERS } from "./locales/ar-names/award-winners";
import { ANIME_AWARD_NAMES, AWARD_CATEGORIES, AWARD_NAMES, AWARD_SCOPES, AWARD_SUBJECTS } from "./locales/ar-names/awards";
import { t } from "./translate";

export function awardTitle(type: AwardType): string {
  return AWARD_NAMES[type].full;
}

export function animeAwardTitle(source: AwardSourceId): string {
  return ANIME_AWARD_NAMES[source];
}

/** "Vinland Saga" → "فينلاند ساغا". One nobody listed keeps its own name. */
export function awardWinner(title: string): string {
  const known = AWARD_WINNERS[title];
  return (typeof known === "number" ? animeNameById(`anilist:${known}`) : known) ?? title;
}

/** "3 جوائز أوسكار" */
export function awardWins(type: AwardType, n: number): string {
  return t("{n} {award} wins", { n, award: AWARD_NAMES[type].of });
}

/** "ترشيحين للأوسكار" */
export function awardNominations(type: AwardType, n: number): string {
  return t("{n} {award} nominations", { n, award: AWARD_NAMES[type].to });
}

const bestOf = (what: string): string | null => {
  const subject = AWARD_SUBJECTS[what];
  return subject ? `أفضل ${subject}` : null;
};

/**
 * "Best Supporting Actress" → "أفضل ممثلة مساعدة". The names come from the
 * bundled lists and from Wikidata, which words the same prize in many ways:
 * they are read in parts. A prize nobody listed keeps its own name.
 */
export function awardCategory(raw: string): string {
  const name = raw.replace(/\s+/g, " ").replace(/[’‘]/g, "'").trim();
  const low = name.toLowerCase();
  const whole = AWARD_CATEGORIES[low];
  if (whole) return whole;
  const core = low.replace(/^(best|outstanding|excellence in)\s+/, "").replace(/^performance by an?\s+(?!cast|ensemble)/, "");
  const direct = bestOf(core);
  if (direct) return direct;
  const parts = core.match(/^(.+?)\s*(?:\s(?:in|for)\s(?:an?\s|the\s)?|\s[·–-]\s|,\s)(.+)$/);
  if (!parts) return name;
  const subject = bestOf(parts[1]);
  const scope = scopeOf(parts[2]);
  return subject && scope ? `${subject} ${scope}` : name;
}

function scopeOf(raw: string): string | null {
  const hit = AWARD_SCOPES[raw] ?? AWARD_SCOPES[raw.replace(/\s[·–-]\s/g, " ")];
  if (hit) return hit;
  // "a Leading Role in a Drama Series"
  const two = raw.match(/^(.+?)\s(?:in|for)\s(?:an?\s)?(.+)$/) ?? raw.match(/^(.+?)\s[·–-]\s(.+)$/);
  const a = two && AWARD_SCOPES[two[1]];
  const b = two && AWARD_SCOPES[two[2].replace(/\s[·–-]\s/g, " ")];
  return a && b ? `${a} ${b}` : null;
}
