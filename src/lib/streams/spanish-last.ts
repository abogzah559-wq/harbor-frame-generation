import type { RankedPicker, ScoredStream } from "./types";

const speaksOnlySpanish = (s: ScoredStream) => s.audioLanguages.length > 0 && s.audioLanguages.every((l) => l.startsWith("Spanish"));

/** Copies dubbed in Spanish and nothing else go last, whatever order the list has: some addons return
 *  almost nothing but these. Not for a Spanish title, and not when the user listens in Spanish. */
export function spanishLast(
  picker: RankedPicker,
  opts: { wanted: string[]; originalLanguage?: string },
  ready: (s: ScoredStream) => boolean,
): RankedPicker {
  if (opts.originalLanguage === "es" || opts.wanted.some((l) => /^(spanish|es|spa)/i.test(l))) return picker;
  const rest: ScoredStream[] = [];
  const last: ScoredStream[] = [];
  for (const s of picker.all) (speaksOnlySpanish(s) ? last : rest).push(s);
  // Nothing else to offer, or a title whose own language is not known and that has nothing but these.
  if (last.length === 0 || rest.length === 0) return picker;
  for (const s of last) s.last = true;
  // The best copy that plays at once stays the choice, even a Spanish one, when no other does.
  const instead = (s: ScoredStream | null | undefined, others: ScoredStream[]) =>
    s?.last ? (others.find(ready) ?? (ready(s) ? s : (others[0] ?? s))) : s;
  const byTier = { ...picker.byTier };
  for (const tier of Object.keys(byTier) as (keyof typeof byTier)[]) {
    byTier[tier] = instead(byTier[tier], rest.filter((s) => s.tier === tier)) ?? undefined;
  }
  return { primary: instead(picker.primary, rest) ?? null, byTier, all: [...rest, ...last] };
}
