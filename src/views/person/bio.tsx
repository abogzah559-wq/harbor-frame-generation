import { useMemo } from "react";
import { useArabicText } from "@/lib/arabic-text";
import { MoreText } from "@/components/more-text";
import { arabicMetaNow } from "@/lib/arabic-meta";
import { creditToMeta, type PersonCredit } from "@/lib/providers/tmdb";

export function Bio({
  text,
  credits,
  onOpenCredit,
}: {
  text: string;
  credits?: PersonCredit[];
  onOpenCredit?: (c: PersonCredit) => void;
}) {
  // One line break between the paragraphs is enough: they are read in a hero.
  const story = useArabicText(text).replace(/\s*\n\s*/g, "\n");
  const content = useMemo(() => {
    if (!credits || credits.length === 0 || !onOpenCredit) return null;
    const byTitle = new Map<string, PersonCredit>();
    for (const c of credits) {
      if (!c.title) continue;
      // The story is told in Arabic, and so may its titles be.
      for (const name of [c.title, arabicMetaNow(creditToMeta(c)).name]) {
        const t = name.trim();
        if (t.length < 4) continue;
        const existing = byTitle.get(t);
        if (!existing || (c.popularity ?? 0) > (existing.popularity ?? 0)) byTitle.set(t, c);
      }
    }
    if (byTitle.size === 0) return null;
    const titles = [...byTitle.keys()].sort((a, b) => b.length - a.length);
    const pattern = titles.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const rx = new RegExp(`(?<![\\p{L}\\p{N}])(${pattern})(?![\\p{L}\\p{N}])`, "gu");
    const parts = story.split(rx);
    return parts.map((part, i) => {
      const credit = byTitle.get(part);
      if (!credit) return <span key={i}>{part}</span>;
      return (
        <button
          key={i}
          type="button"
          onClick={() => onOpenCredit(credit)}
          className="font-semibold text-ink transition-colors hover:text-accent"
        >
          {part}
        </button>
      );
    });
  }, [story, credits, onOpenCredit]);

  return (
    <div className="max-w-2xl">
      <MoreText text={story} lines={6} className="text-field leading-relaxed text-ink-muted">
        {content}
      </MoreText>
    </div>
  );
}
