/** What a person did in a film: TMDB writes the job and notes on the character in English. */
import { t } from "./translate";

export function characterText(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\(voice\)/gi, ` (${t("voice")})`)
    .replace(/\s*\((?:uncredited|sin acreditar)\)/gi, "")
    .replace(/\s*\(archive footage\)/gi, ` (${t("from the archive")})`)
    .replace(/^((?:self|himself|herself)\s*-\s*)?host$/i, "$1Presenter")
    .replace(/^(?:self|himself|herself|themselves)(?:\s+-\s+(guest|presenter|narrator|judge|contestant))?(?=$|\s*[(/,;]|\s+-\s)/i, (_, part?: string) =>
      part ? t(part[0].toUpperCase() + part.slice(1).toLowerCase()) : t("As themselves"),
    )
    .replace(/^(narrator|presenter|various|additional voices)$/i, (whole) => t(whole[0].toUpperCase() + whole.slice(1).toLowerCase()))
    .trim();
}

export function roleText(credit: { character?: string | null; job?: string | null }): string {
  if (credit.character?.trim()) return characterText(credit.character);
  return credit.job?.trim() ? t(credit.job.trim()) : "";
}
