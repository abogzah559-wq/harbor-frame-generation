import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Trophy, X } from "lucide-react";
import { useT, useUiLanguage } from "@/lib/i18n";
import { LEAGUES, LEAGUE_GROUPS, getLeagueLabel, getGroupLabel, type LeagueDef } from "@/lib/sports/espn";
import { FitText } from "@/components/fit-text";

interface SportsCustomizeModalProps {
  selected: string[];
  onSave: (keys: string[]) => void;
  onClose: () => void;
}

export function SportsCustomizeModal({ selected, onSave, onClose }: SportsCustomizeModalProps) {
  const t = useT();
  useUiLanguage();
  const [draft, setDraft] = useState<Set<string>>(new Set(selected));
  const [activeGroup, setActiveGroup] = useState<string>("all");

  const toggle = (key: string) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleGroup = (group: string) => {
    const keys = LEAGUES.filter((l) => l.group === group).map((l) => l.key);
    const allSelected = keys.every((k) => draft.has(k));
    setDraft((prev) => {
      const next = new Set(prev);
      if (allSelected) keys.forEach((k) => next.delete(k));
      else keys.forEach((k) => next.add(k));
      return next;
    });
  };

  const selectAll = () => setDraft(new Set(LEAGUES.map((l) => l.key)));
  const clearAll = () => setDraft(new Set());

  const filteredLeagues = activeGroup === "all"
    ? LEAGUES
    : LEAGUES.filter((l) => l.group === activeGroup);

  const groupLeaguesMap = new Map<string, LeagueDef[]>();
  for (const g of LEAGUE_GROUPS) {
    groupLeaguesMap.set(g.key, LEAGUES.filter((l) => l.group === g.key));
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      style={{ backdropFilter: "blur(12px)", backgroundColor: "rgba(0,0,0,0.65)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("sports.customize.title")}
        className="relative flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-edge bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 px-6 pb-4 pt-5">
          <div>
            <h2 className="section-title">{t("sports.customize.title")}</h2>
            <p className="text-label text-ink-muted">{t("sports.customize.selected", { n: draft.size })}</p>
          </div>
          <button onClick={onClose} aria-label={t("Close")} className="btn btn-icon btn-sm">
            <X size={18} />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 border-b border-edge-soft px-6 pb-4">
          <GroupTab
            active={activeGroup === "all"}
            label={t("sports.customize.all")}
            onClick={() => setActiveGroup("all")}
          />
          {LEAGUE_GROUPS.map((g) => {
            const groupLeagues = groupLeaguesMap.get(g.key) ?? [];
            const selectedCount = groupLeagues.filter((l) => draft.has(l.key)).length;
            return (
              <GroupTab
                key={g.key}
                active={activeGroup === g.key}
                label={getGroupLabel(g)}
                badge={selectedCount > 0 ? selectedCount : undefined}
                onClick={() => setActiveGroup(g.key)}
              />
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {activeGroup !== "all" ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {filteredLeagues.map((league) => (
                <LeagueCard
                  key={league.key}
                  league={league}
                  selected={draft.has(league.key)}
                  onToggle={() => toggle(league.key)}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {LEAGUE_GROUPS.map((g) => {
                const leagues = groupLeaguesMap.get(g.key) ?? [];
                const allSel = leagues.every((l) => draft.has(l.key));
                return (
                  <div key={g.key}>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-label font-semibold text-ink-muted">{getGroupLabel(g)}</h3>
                      <button
                        onClick={() => toggleGroup(g.key)}
                        className="text-body font-medium text-ink-muted transition-colors hover:text-ink"
                      >
                        {allSel ? t("sports.customize.deselectGroupAll") : t("sports.customize.selectGroupAll")}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {leagues.map((league) => (
                        <LeagueCard
                          key={league.key}
                          league={league}
                          selected={draft.has(league.key)}
                          onToggle={() => toggle(league.key)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-edge-soft px-6 py-4">
          <div className="flex gap-2">
            <button
              onClick={selectAll}
              className="btn btn-quiet btn-sm"
            >
              {t("sports.customize.selectAll")}
            </button>
            <button
              onClick={clearAll}
              className="btn btn-quiet btn-sm"
            >
              {t("sports.customize.clearAll")}
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="btn btn-sm"
            >
              {t("sports.customize.cancel")}
            </button>
            <button
              onClick={() => { onSave([...draft]); onClose(); }}
              className="btn btn-primary btn-sm"
            >
              {t("sports.customize.save")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function GroupTab({
  active, label, badge, onClick,
}: {
  active: boolean;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex h-9 shrink-0 items-center gap-2 rounded-full border px-4 text-label font-medium transition-colors ${
        active
          ? "border-transparent bg-ink text-canvas"
          : "border-edge-soft bg-elevated text-ink-muted hover:border-edge hover:text-ink"
      }`}
    >
      {label}
      {badge !== undefined && (
        <span className={active ? "text-canvas/75" : "text-ink-subtle"}>{badge}</span>
      )}
    </button>
  );
}

function LeagueCard({
  league, selected, onToggle,
}: {
  league: LeagueDef;
  selected: boolean;
  onToggle: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);
  return (
    <button
      onClick={onToggle}
      aria-pressed={selected}
      className={`flex h-14 items-center gap-3 rounded-lg border px-3 text-start transition-colors ${
        selected
          ? "border-ink/50 bg-raised"
          : "border-edge-soft bg-elevated hover:border-edge hover:bg-raised"
      }`}
    >
      {!imgErr ? (
        <img
          src={league.logo}
          alt=""
          draggable={false}
          onError={() => setImgErr(true)}
          className="h-8 w-8 shrink-0 object-contain"
        />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center text-ink-subtle">
          <Trophy size={20} strokeWidth={1.6} />
        </span>
      )}
      <FitText className="min-w-0 flex-1 text-label font-medium text-ink">
        {getLeagueLabel(league)}
      </FitText>
      {selected && (
        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink">
          <Check size={12} strokeWidth={3} className="text-canvas" />
        </div>
      )}
    </button>
  );
}
