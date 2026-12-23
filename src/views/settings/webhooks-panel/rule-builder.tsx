import { Plus, Trash2, X, Zap } from "lucide-react";
import { useState } from "react";
import { useT, t, formatDuration, t as uiText } from "@/lib/i18n";
import { MOVIE_GENRES } from "@/lib/feed/tags";
import type { Settings, WebhookTrigger } from "@/lib/settings";
import { Dropdown } from "@/components/dropdown";
import { useEscape } from "@/lib/use-escape";
import { Switch, ToggleRow } from "../shared";
import { countryName } from "@/lib/i18n/format";

type Rule = Settings["webhookRules"][number];
type TrackedPerson = Settings["customCalendar"]["trackedPeople"][number];

const EVENT_LABELS: Record<WebhookTrigger["event"], string> = {
  newMovie: "A new movie comes out",
  newSeries: "A new series comes out",
  newAnime: "A new anime comes out",
  fromTrackedPerson: "Someone I track has a new release",
  fromGenre: "A specific genre releases",
  fromProvider: "A streamer releases something",
  fromCountry: "A country releases something",
  fromTraktAnticipated: "Trakt anticipated picks up something",
  fromTraktWatchlist: "My Trakt watchlist updates",
  liveTvEvent: "A Live TV program is about to start",
};

const EVENT_ORDER: WebhookTrigger["event"][] = [
  "newMovie",
  "newSeries",
  "newAnime",
  "fromTrackedPerson",
  "fromGenre",
  "fromProvider",
  "fromCountry",
  "liveTvEvent",
  "fromTraktAnticipated",
  "fromTraktWatchlist",
];

const PROVIDERS: Array<{ id: number; name: string }> = [
  { id: 8, name: "Netflix" },
  { id: 9, name: "Prime" },
  { id: 337, name: "Disney+" },
  { id: 384, name: "Max" },
  { id: 15, name: "Hulu" },
  { id: 350, name: "Apple TV+" },
  { id: 531, name: "Paramount+" },
  { id: 386, name: "Peacock" },
  { id: 283, name: "Crunchyroll" },
];

const COUNTRIES: Array<{ code: string; name: string }> = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "JP", name: "Japan" },
  { code: "KR", name: "South Korea" },
  { code: "FR", name: "France" },
  { code: "DE", name: "Germany" },
  { code: "ES", name: "Spain" },
  { code: "IN", name: "India" },
];

function defaultTrigger(event: WebhookTrigger["event"]): WebhookTrigger {
  switch (event) {
    case "fromGenre":
      return { event: "fromGenre", genreIds: [], mediaType: "movie" };
    case "fromProvider":
      return { event: "fromProvider", providerIds: [] };
    case "fromCountry":
      return { event: "fromCountry", countryCodes: [] };
    case "fromTrackedPerson":
      return { event: "fromTrackedPerson", personIds: [] };
    case "liveTvEvent":
      return { event: "liveTvEvent", favoritesOnly: true, leadMinutes: 15 };
    default:
      return { event } as WebhookTrigger;
  }
}

function describeTrigger(trigger: WebhookTrigger, trackedPeople: TrackedPerson[]): string {
  switch (trigger.event) {
    case "newMovie": return t("Any new movie");
    case "newSeries": return t("Any new series");
    case "newAnime": return t("Any new anime");
    case "fromTrackedPerson": {
      const ids = trigger.personIds ?? [];
      if (ids.length === 0) return t("Any of the {n} people you follow", { n: trackedPeople.length });
      const names = ids
        .map((id) => trackedPeople.find((p) => p.id === id)?.name)
        .filter(Boolean) as string[];
      return names.join("، ") || t("Tracked people");
    }
    case "fromGenre":
      return trigger.genreIds.length === 0
        ? t("Any genre")
        : `${trigger.mediaType === "movie" ? t("Movies") : t("Series")}: ${trigger.genreIds
            .map((id) => Object.entries(MOVIE_GENRES).find(([, gid]) => gid === id)?.[0])
            .filter((name): name is string => !!name)
            .map((name) => t(name))
            .join("، ")}`;
    case "fromProvider":
      return trigger.providerIds.length === 0
        ? t("Any streamer")
        : trigger.providerIds.map((id) => PROVIDERS.find((p) => p.id === id)?.name).filter(Boolean).join(", ");
    case "fromCountry":
      return trigger.countryCodes.length === 0
        ? t("Any country")
        : trigger.countryCodes.map((c) => t(COUNTRIES.find((x) => x.code === c)?.name ?? c)).join("، ");
    case "fromTraktAnticipated": return t("Trakt anticipated");
    case "fromTraktWatchlist": return t("Your Trakt watchlist");
    case "liveTvEvent":
      return [
        t("Live TV"),
        trigger.favoritesOnly ? t("Favorites") : t("All channels"),
        t("{length} before", { length: formatDuration(trigger.leadMinutes ?? 15) }),
      ].join(" · ");
  }
}

function genId(): string {
  return `rule-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000).toString(36)}`;
}

export function RuleBuilder({
  rules,
  onChange,
  trackedPeople,
  canDiscord,
  canTelegram,
}: {
  rules: Rule[];
  onChange: (rules: Rule[]) => void;
  trackedPeople: TrackedPerson[];
  canDiscord: boolean;
  canTelegram: boolean;
}) {
  const t = useT();
  const [editing, setEditing] = useState<Rule | null>(null);

  const upsert = (rule: Rule) => {
    const exists = rules.some((r) => r.id === rule.id);
    onChange(exists ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule]);
    setEditing(null);
  };
  const remove = (id: string) => onChange(rules.filter((r) => r.id !== id));
  const toggleEnabled = (id: string) =>
    onChange(rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));

  const startNew = () =>
    setEditing({
      id: genId(),
      name: "",
      enabled: true,
      trigger: { event: "newMovie" },
      channels: { discord: canDiscord, telegram: false },
    });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-edge-soft bg-canvas/40 p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-label font-bold text-ink-muted">
            <Zap size={11} strokeWidth={2.3} />
            {t("AUTOMATIONS")}
          </span>
          <p className="text-body text-ink-muted">
            {t("Each rule fires independently. Define what triggers a ping and where it goes.")}
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          disabled={!canDiscord && !canTelegram}
          className="flex h-10 items-center gap-1.5 rounded-full bg-ink px-3.5 text-body font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <Plus size={13} strokeWidth={2.4} />
          {t("New rule")}
        </button>
      </div>
      {!canDiscord && !canTelegram && (
        <div className="rounded-lg border border-amber-200/30 bg-amber-200/5 px-3 py-2 text-body text-amber-200/85">
          {t("Add a Discord or Telegram URL above before creating rules.")}
        </div>
      )}
      {rules.length === 0 ? (
        <div className="rounded-lg border border-dashed border-edge-soft/60 bg-canvas/20 px-3 py-6 text-center text-body text-ink-muted">
          {t("No automations yet. Hit New rule to wire one up.")}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {rules.map((r) => (
            <li
              key={r.id}
              className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 transition-colors ${
                r.enabled ? "border-edge-soft bg-elevated/40" : "border-edge-soft/40 bg-canvas/20 opacity-60"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleEnabled(r.id)}
                aria-label={r.enabled ? uiText("Disable rule") : uiText("Enable rule")}
                className="shrink-0 min-h-10"
              >
                <Switch on={r.enabled} />
              </button>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-label font-semibold text-ink">
                  {r.name || uiText(EVENT_LABELS[r.trigger.event])}
                </span>
                <span className="truncate text-body text-ink-muted">
                  {describeTrigger(r.trigger, trackedPeople)} →{" "}
                  {[r.channels.discord && t("Discord"), r.channels.telegram && t("Telegram")]
                    .filter(Boolean)
                    .join(" + ") || uiText("no channel")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditing(r)}
                className="rounded-full px-2.5 py-1 text-body font-medium text-ink-muted hover:bg-canvas/60 hover:text-ink min-h-10"
              >
                {uiText("Edit")}
              </button>
              <button
                type="button"
                onClick={() => remove(r.id)}
                aria-label={uiText("Delete rule")}
                className="flex h-10 w-10 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-danger/15 hover:text-danger"
              >
                <Trash2 size={12} strokeWidth={1.9} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <RuleEditor
          rule={editing}
          trackedPeople={trackedPeople}
          canDiscord={canDiscord}
          canTelegram={canTelegram}
          onSave={upsert}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function RuleEditor({
  rule,
  trackedPeople,
  canDiscord,
  canTelegram,
  onSave,
  onCancel,
}: {
  rule: Rule;
  trackedPeople: TrackedPerson[];
  canDiscord: boolean;
  canTelegram: boolean;
  onSave: (rule: Rule) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState<Rule>(rule);
  useEscape(true, onCancel);

  const setEvent = (event: WebhookTrigger["event"]) => {
    setDraft((d) => ({ ...d, trigger: defaultTrigger(event) }));
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-canvas/80 p-6 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-[560px] flex-col gap-5 overflow-y-auto rounded-2xl border border-edge-soft bg-elevated p-6 shadow-[0_28px_80px_-20px_rgba(0,0,0,0.7)]">
        <div className="flex items-start justify-between">
          <h2 className="text-heading font-semibold text-ink">
            {rule.name ? uiText("Edit rule") : uiText("New rule")}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label={uiText("Close")}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-subtle hover:bg-canvas/70 hover:text-ink"
          >
            <X size={14} strokeWidth={2.2} />
          </button>
        </div>

        <Field label="Name">
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder={uiText(EVENT_LABELS[draft.trigger.event])}
            maxLength={80}
            className="field w-full"
          />
        </Field>

        <Field label="WHEN">
          <Dropdown
            aria-label={t("WHEN")}
            value={draft.trigger.event}
            onChange={(v) => setEvent(v as WebhookTrigger["event"])}
            options={EVENT_ORDER.map((ev) => ({ value: ev, label: t(EVENT_LABELS[ev]) }))}
          />
        </Field>

        {draft.trigger.event === "fromGenre" && (
          <TriggerSubFields>
            <SubSelect
              label="Media type"
              value={draft.trigger.mediaType}
              options={[
                { value: "movie", label: "Movies" },
                { value: "tv", label: "Series" },
              ]}
              onChange={(v) =>
                setDraft({ ...draft, trigger: { ...(draft.trigger as Extract<WebhookTrigger, { event: "fromGenre" }>), mediaType: v as "movie" | "tv" } })
              }
            />
            <SubChips
              label="Genres"
              items={Object.entries(MOVIE_GENRES).map(([name, id]) => ({
                key: String(id),
                label: uiText(name),
                selected: (draft.trigger as Extract<WebhookTrigger, { event: "fromGenre" }>).genreIds.includes(id),
                onToggle: () => {
                  const t = draft.trigger as Extract<WebhookTrigger, { event: "fromGenre" }>;
                  const next = t.genreIds.includes(id)
                    ? t.genreIds.filter((x) => x !== id)
                    : [...t.genreIds, id];
                  setDraft({ ...draft, trigger: { ...t, genreIds: next } });
                },
              }))}
            />
          </TriggerSubFields>
        )}

        {draft.trigger.event === "fromProvider" && (
          <TriggerSubFields>
            <SubChips
              label="Streamers"
              items={PROVIDERS.map((p) => ({
                key: String(p.id),
                label: p.name,
                selected: (draft.trigger as Extract<WebhookTrigger, { event: "fromProvider" }>).providerIds.includes(p.id),
                onToggle: () => {
                  const t = draft.trigger as Extract<WebhookTrigger, { event: "fromProvider" }>;
                  const next = t.providerIds.includes(p.id)
                    ? t.providerIds.filter((x) => x !== p.id)
                    : [...t.providerIds, p.id];
                  setDraft({ ...draft, trigger: { ...t, providerIds: next } });
                },
              }))}
            />
          </TriggerSubFields>
        )}

        {draft.trigger.event === "fromCountry" && (
          <TriggerSubFields>
            <SubChips
              label="Countries"
              items={COUNTRIES.map((c) => ({
                key: c.code,
                label: countryName(c.code, c.name),
                selected: (draft.trigger as Extract<WebhookTrigger, { event: "fromCountry" }>).countryCodes.includes(c.code),
                onToggle: () => {
                  const t = draft.trigger as Extract<WebhookTrigger, { event: "fromCountry" }>;
                  const next = t.countryCodes.includes(c.code)
                    ? t.countryCodes.filter((x) => x !== c.code)
                    : [...t.countryCodes, c.code];
                  setDraft({ ...draft, trigger: { ...t, countryCodes: next } });
                },
              }))}
            />
          </TriggerSubFields>
        )}

        {draft.trigger.event === "liveTvEvent" && (
          <TriggerSubFields>
            <ToggleRow
              label={t("Only my favorited channels")}
              value={(draft.trigger as Extract<WebhookTrigger, { event: "liveTvEvent" }>).favoritesOnly !== false}
              onChange={(v) => {
                const trigger = draft.trigger as Extract<WebhookTrigger, { event: "liveTvEvent" }>;
                setDraft({ ...draft, trigger: { ...trigger, favoritesOnly: v } });
              }}
            />
            <SubSelect
              label={t("Heads up")}
              value={String((draft.trigger as Extract<WebhookTrigger, { event: "liveTvEvent" }>).leadMinutes ?? 15)}
              options={[5, 10, 15, 30, 60, 120].map((m) => ({
                value: String(m),
                label: t("{length} before", { length: formatDuration(m) }),
              }))}
              onChange={(v) => {
                const trigger = draft.trigger as Extract<WebhookTrigger, { event: "liveTvEvent" }>;
                setDraft({ ...draft, trigger: { ...trigger, leadMinutes: Number(v) } });
              }}
            />
            <p className="text-body text-ink-muted">
              {uiText("Harbor scans your IPTV playlists' EPG every 30 min for programs about to start.")}
            </p>
          </TriggerSubFields>
        )}

        {draft.trigger.event === "fromTrackedPerson" && trackedPeople.length === 0 && (
          <div className="rounded-lg border border-amber-200/30 bg-amber-200/5 px-3 py-2 text-body text-amber-200/85">
            {uiText("Add people in the Custom calendar manager first, then come back here.")}
          </div>
        )}

        {draft.trigger.event === "fromTrackedPerson" && trackedPeople.length > 0 && (
          <TriggerSubFields>
            <SubChips
              label="People (empty = all tracked)"
              items={trackedPeople.map((p) => ({
                key: String(p.id),
                label: p.name,
                selected: (
                  (draft.trigger as Extract<WebhookTrigger, { event: "fromTrackedPerson" }>).personIds ?? []
                ).includes(p.id),
                onToggle: () => {
                  const t = draft.trigger as Extract<WebhookTrigger, { event: "fromTrackedPerson" }>;
                  const cur = t.personIds ?? [];
                  const next = cur.includes(p.id) ? cur.filter((x) => x !== p.id) : [...cur, p.id];
                  setDraft({ ...draft, trigger: { ...t, personIds: next } });
                },
              }))}
            />
          </TriggerSubFields>
        )}

        <Field label="THEN notify on">
          <div className="flex gap-2">
            <ChannelToggle
              label="Discord"
              on={draft.channels.discord}
              disabled={!canDiscord}
              onToggle={() => setDraft({ ...draft, channels: { ...draft.channels, discord: !draft.channels.discord } })}
            />
            <ChannelToggle
              label="Telegram"
              on={draft.channels.telegram}
              disabled={!canTelegram}
              onToggle={() => setDraft({ ...draft, channels: { ...draft.channels, telegram: !draft.channels.telegram } })}
            />
          </div>
        </Field>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl px-4 text-body font-medium text-ink-muted hover:text-ink"
          >
            {uiText("Cancel")}
          </button>
          <button
            type="button"
            onClick={() => onSave(draft)}
            disabled={!draft.channels.discord && !draft.channels.telegram}
            className="h-10 rounded-xl bg-ink px-5 text-body font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {uiText("Save rule")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-label font-semibold text-ink-muted">{uiText(label)}</span>
      {children}
    </label>
  );
}

function TriggerSubFields({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-edge-soft/60 bg-canvas/30 p-3.5">
      {children}
    </div>
  );
}

function SubSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="min-w-[110px] text-label font-semibold text-ink-muted">{t(label)}</span>
      <Dropdown
        aria-label={t(label)}
        value={value}
        onChange={onChange}
        options={options.map((o) => ({ value: o.value, label: t(o.label) }))}
        className="min-w-[180px] flex-1"
      />
    </div>
  );
}

function SubChips({
  label,
  items,
}: {
  label: string;
  items: Array<{ key: string; label: string; selected: boolean; onToggle: () => void }>;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-label font-semibold text-ink-muted">{uiText(label)}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            onClick={it.onToggle}
            className={`h-10 rounded-full border px-2.5 text-body font-medium transition-colors ${
              it.selected
                ? "border-accent/55 bg-accent/15 text-accent"
                : "border-edge-soft bg-canvas/40 text-ink-muted hover:border-edge hover:text-ink"
            }`}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ChannelToggle({
  label,
  on,
  disabled,
  onToggle,
}: {
  label: string;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onToggle()}
      disabled={disabled}
      className={`flex h-10 items-center gap-2 rounded-full border px-4 text-body font-semibold transition-colors ${
        disabled
          ? "cursor-not-allowed border-edge-soft/40 text-ink-muted opacity-60"
          : on
            ? "border-ink bg-ink text-canvas"
            : "border-edge-soft bg-canvas/40 text-ink-muted hover:border-edge hover:text-ink"
      }`}
      title={disabled ? uiText("Configure URL above first") : undefined}
    >
      {uiText(label)}
    </button>
  );
}
