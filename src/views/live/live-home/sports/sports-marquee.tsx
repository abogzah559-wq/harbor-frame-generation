import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CalendarX2, Settings2 } from "lucide-react";
import { Kashida } from "@/components/kashida";
import { useT, useUiLanguage } from "@/lib/i18n";
import { liveCount, getLeagueLabel, type LeagueDef, type SportsGame } from "@/lib/sports/espn";
import { hiddenEnds, scrollOn } from "@/lib/scroll-dir";
import { LiveBadge } from "../../live-badge";
import { SportsCard } from "./sports-card";
import { SportsCustomizeModal } from "./sports-customize-modal";
import { PictureImg } from "@/components/picture";

/** Whole cards only: the row never ends in the middle of one, and a few cards
 *  (`--have`) share all of it. */
const CARDS =
  "grid grid-flow-col gap-4 [--n:2] md:[--n:3] xl:[--n:4] min-[106rem]:[--n:5] min-[144rem]:[--n:6] auto-cols-[calc((100%-(min(var(--n),var(--have))-1)*16px)/min(var(--n),var(--have)))]";
const have = (n: number) => ({ "--have": Math.max(4, n) }) as CSSProperties;

export function SportsMarquee({
  games,
  loading,
  leagues,
  selected,
  selectedLeagues,
  onLeague,
  onLeaguesChange,
  onSelect,
}: {
  games: SportsGame[];
  loading: boolean;
  leagues: LeagueDef[];
  selected: string;
  selectedLeagues: string[];
  onLeague: (key: string) => void;
  onLeaguesChange: (keys: string[]) => void;
  onSelect: (g: SportsGame) => void;
}) {
  const t = useT();
  useUiLanguage();
  const trackRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  const live = liveCount(games);
  const [showCustomize, setShowCustomize] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || games.length <= 3) return;
    const id = window.setInterval(() => {
      const el = trackRef.current;
      if (!el || pausedRef.current) return;
      const card = el.firstElementChild?.getBoundingClientRect().width ?? 0;
      if (hiddenEnds(el).after) scrollOn(el, card + 16);
      else el.scrollTo({ left: 0, behavior: "smooth" });
    }, 6000);
    return () => window.clearInterval(id);
  }, [games.length]);

  return (
    <>
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="section-title"><Kashida>{t("Live & Upcoming")}</Kashida></h2>
            {live > 0 && <LiveBadge text={t("{n} LIVE", { n: live })} />}
          </div>
          <button onClick={() => setShowCustomize(true)} className="btn btn-sm">
            <Settings2 size={18} />
            {t("sports.customize")}
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <LeagueChip active={selected === "all"} onClick={() => onLeague("all")} label={t("All")} />
          {leagues.filter((l) => selectedLeagues.includes(l.key)).map((l) => (
            <LeagueChip
              key={l.key}
              active={selected === l.key}
              onClick={() => onLeague(l.key)}
              label={getLeagueLabel(l)}
              logo={l.logo}
            />
          ))}
        </div>
        {games.length > 0 ? (
          <div
            ref={trackRef}
            style={have(games.length)}
            onMouseEnter={() => { pausedRef.current = true; }}
            onMouseLeave={() => { pausedRef.current = false; }}
            className={`${CARDS} -mx-px overflow-x-auto scroll-px-px px-px [scroll-snap-type:x_mandatory] [&>*]:[scroll-snap-align:start] [&::-webkit-scrollbar]:hidden [scrollbar-width:none]`}
          >
            {games.map((g) => (
              <SportsCard key={g.id} game={g} onSelect={onSelect} />
            ))}
          </div>
        ) : loading ? (
          <div aria-hidden style={have(6)} className={`${CARDS} overflow-hidden`}>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-xl bg-elevated" />
            ))}
          </div>
        ) : (
          <div className="flex h-36 items-center gap-5 rounded-xl border border-edge-soft bg-surface px-6">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-raised text-ink-muted">
              <CalendarX2 size={26} strokeWidth={1.6} />
            </span>
            <div className="min-w-0">
              <h3 className="text-subtitle font-bold text-ink">{t("No live or upcoming games right now.")}</h3>
              <p className="text-field text-ink-muted">{t("Matches of the leagues you picked show up here on their day.")}</p>
            </div>
          </div>
        )}
      </section>
      {showCustomize && (
        <SportsCustomizeModal
          selected={selectedLeagues}
          onSave={onLeaguesChange}
          onClose={() => setShowCustomize(false)}
        />
      )}
    </>
  );
}

function LeagueChip({
  active,
  onClick,
  label,
  logo,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  logo?: string;
}) {
  const [err, setErr] = useState(false);
  return (
    <button
      onClick={onClick}
      className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-label font-medium transition-colors ${
        active
          ? "border-transparent bg-ink text-canvas"
          : "border-edge-soft/60 bg-elevated text-ink-muted hover:border-edge hover:text-ink"
      }`}
    >
      {logo && !err && (
        <PictureImg
          src={logo}
          onFail={() => setErr(true)}
          className="h-6 w-6 shrink-0 object-contain"
        />
      )}
      <span className="truncate">{label}</span>
    </button>
  );
}
