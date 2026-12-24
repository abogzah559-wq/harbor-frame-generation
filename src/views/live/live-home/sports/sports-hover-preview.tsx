import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import type { SportsGame, SportsMatchDetail } from "@/lib/sports/espn";
import { fetchMatchSummary } from "@/lib/sports/espn";
import { leagueName, matchEventText, matchStatus, sideScore } from "@/lib/sports/arabic";
import { TeamCrest } from "./team-crest";
import { FitText } from "@/components/fit-text";

export function SportsHoverPreview({
  game,
  children,
  onSelect,
}: {
  game: SportsGame;
  children: React.ReactNode;
  onSelect?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [detail, setDetail] = useState<SportsMatchDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!hovered) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }
    let active = true;
    timerRef.current = window.setTimeout(() => {
      setLoading(true);
      fetchMatchSummary(game.league, game.id).then((res) => {
        if (!active) return;
        if (res) setDetail(res);
        setLoading(false);
      });
    }, 400); // 400ms hover delay before fetching

    return () => {
      active = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [hovered, game.id, game.league]);

  return (
    <div
      ref={containerRef}
      className="relative flex w-full"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onSelect}
    >
      {children}
      {hovered && <PreviewPortal container={containerRef.current} game={game} detail={detail} loading={loading} />}
    </div>
  );
}

function PreviewPortal({
  container,
  game,
  detail,
  loading,
}: {
  container: HTMLDivElement | null;
  game: SportsGame;
  detail: SportsMatchDetail | null;
  loading: boolean;
}) {
  const t = useT();
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!container) return;
    const updatePos = () => {
      const rect = container.getBoundingClientRect();
      setPos({
        top: rect.top - 10,
        left: rect.left + rect.width / 2,
      });
    };
    updatePos();
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
    };
  }, [container]);

  if (!container) return null;

  return createPortal(
    <div
      className="pointer-events-none fixed z-[9999] flex w-[320px] -translate-x-1/2 -translate-y-[calc(100%+12px)] flex-col gap-4 overflow-hidden rounded-xl bg-elevated p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.78)] ring-1 ring-edge animate-preview-in"
      style={{ top: pos.top, left: pos.left, transformOrigin: "bottom" }}
    >
      <div className="flex items-center justify-between gap-3 text-body font-semibold">
        <FitText className="text-ink-muted">{leagueName(game.league)}</FitText>
        <span className="shrink-0 text-ink">{matchStatus(game)}</span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <PreviewSide side={game.home} />
        <span className="text-title font-bold">
          {game.state === "pre" ? t("VS") : `${sideScore(game.home) || "0"} - ${sideScore(game.away) || "0"}`}
        </span>
        <PreviewSide side={game.away} />
      </div>

      {loading && (
        <div className="flex h-12 items-center justify-center">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-subtle border-t-transparent" />
        </div>
      )}

      {detail && detail.events && detail.events.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-edge-soft pt-3">
          {detail.events.slice(0, 3).map((e, i) => (
            <div key={i} className="flex items-center gap-2 text-body">
              <span className="w-10 shrink-0 font-bold text-ink-muted">{e.time}</span>
              <span className="flex-1 truncate text-ink">{matchEventText(e)}</span>
            </div>
          ))}
          {detail.events.length > 3 && (
            <span className="text-center text-caption font-semibold text-ink-subtle">
              {t("+{n} more events", { n: detail.events.length - 3 })}
            </span>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}

function PreviewSide({ side }: { side: SportsGame["home"] }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-2">
      <TeamCrest side={side} className="h-12 w-12" letter="text-label" />
      <FitText lines={2} data-no-translate className="text-center max-w-full text-body font-semibold text-ink">{side.abbr || side.name}</FitText>
    </span>
  );
}
