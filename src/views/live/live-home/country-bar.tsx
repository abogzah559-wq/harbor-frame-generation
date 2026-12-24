import { useState } from "react";
import { Globe } from "lucide-react";
import { Kashida } from "@/components/kashida";
import { useT, formatNumber } from "@/lib/i18n";
import { countryName } from "@/lib/i18n/format";
import { flagUrl, type Country } from "@/lib/iptv/country-detect";
import { FitText } from "@/components/fit-text";

/** Real countries by their code; the groups that are not one country ("Nordic") by their name. */
function countryLabel(c: Country, t: (key: string) => string): string {
  return /^[A-Z]{2}$/.test(c.code) ? countryName(c.code, c.name) : t(c.name);
}

export function CountryBar({
  countries,
  selected,
  onToggle,
  onClear,
}: {
  countries: Array<Country & { count: number }>;
  selected: string[];
  onToggle: (code: string) => void;
  onClear: () => void;
}) {
  const t = useT();
  if (countries.length < 2) return null;
  const sel = new Set(selected);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="section-title"><Kashida>{t("Browse by country")}</Kashida></h2>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Chip active={sel.size === 0} onClick={onClear} label={t("All")} />
        {countries.map((c) => (
          <Chip
            key={c.code}
            active={sel.has(c.code)}
            onClick={() => onToggle(c.code)}
            label={countryLabel(c, t)}
            code={c.code}
            short={c.short}
            count={c.count}
          />
        ))}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
  code,
  short,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  code?: string;
  short?: string;
  count?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex h-10 shrink-0 items-center gap-2 rounded-full border pe-4 ps-3 text-label font-medium transition-colors ${
        active
          ? "border-transparent bg-ink text-canvas"
          : "border-edge-soft/60 bg-elevated text-ink-muted hover:border-edge hover:text-ink"
      }`}
    >
      {code ? (
        <FlagMark code={code} short={short ?? code} active={active} />
      ) : (
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full ${
            active ? "bg-canvas/20 text-canvas" : "bg-canvas/70 text-ink-subtle"
          }`}
        >
          <Globe size={13} strokeWidth={2.2} />
        </span>
      )}
      <FitText className="max-w-[150px]">{label}</FitText>
      {count != null && (
        <span className={`text-body ${active ? "text-canvas/75" : "text-ink-subtle"}`}>
          {formatNumber(count)}
        </span>
      )}
    </button>
  );
}

function FlagMark({ code, short, active }: { code: string; short: string; active: boolean }) {
  const [err, setErr] = useState(false);
  const url = flagUrl(code);
  if (url && !err) {
    return (
      <img
        src={url}
        alt=""
        draggable={false}
        onError={() => setErr(true)}
        className="h-[18px] w-[26px] shrink-0 rounded-[3px] object-cover ring-1 ring-black/25"
      />
    );
  }
  return (
    <span
      className={`flex h-6 min-w-[28px] items-center justify-center rounded-full px-1 text-caption font-bold ${
        active ? "bg-canvas/20 text-canvas" : "bg-canvas/70 text-ink-subtle"
      }`}
    >
      {short}
    </span>
  );
}
