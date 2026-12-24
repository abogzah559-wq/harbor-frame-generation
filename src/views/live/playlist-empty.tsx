import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  Clock,
  Globe2,
  Grid2x2,
  MonitorPlay,
  ShieldCheck,
  Tv,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  EMPTY_FORM,
  type PlaylistFormValue,
  type PlaylistKind,
} from "./source-picker/playlist-form";
import { useEscape } from "@/lib/use-escape";

export function PlaylistEmpty({
  onSave,
  films = false,
}: {
  onSave: (entry: PlaylistFormValue) => void;
  /** On the page of the provider's films and series. */
  films?: boolean;
}) {
  const [stage, setStage] = useState<"intro" | "form">("intro");
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {stage === "intro" ? (
        <Intro films={films} onContinue={() => setStage("form")} />
      ) : (
        <Form onBack={() => setStage("intro")} onSave={onSave} />
      )}
    </div>
  );
}

function Intro({ films, onContinue }: { films: boolean; onContinue: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-full flex-col justify-center gap-[clamp(32px,4vw,96px)] px-gutter py-8">
      <header className="flex flex-col items-start gap-5">
        <h1 className="page-title text-ink">{films ? t("Your provider's movies and series") : t("Connect a playlist to get started.")}</h1>
        <p className="max-w-[60ch] text-subtitle leading-relaxed text-ink-muted min-[144rem]:text-heading">
          {films
            ? t("Connect a playlist, and the movies and series in it appear here: every series with its seasons and episodes, and a search of their own.")
            : t("Connect any IPTV provider. Its channels are sorted by category, and the TV guide loads by itself when the provider has one.")}
        </p>
        <button onClick={onContinue} className="btn btn-lg btn-primary group mt-3">
          {t("Connect a provider")}
          <ArrowRight
            size={18}
            strokeWidth={2.4}
            className="dir-icon transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
          />
        </button>
      </header>

      <div className={`grid gap-4 sm:grid-cols-2 min-[144rem]:gap-6 ${films ? "max-w-[60rem] min-[144rem]:max-w-[80rem]" : "xl:grid-cols-4"}`}>
        {!films && (
          <>
            <Feature
              icon={<Grid2x2 strokeWidth={1.8} />}
              title={t("Multi-view")}
              body={t("Watch up to four channels at once.")}
            />
            <Feature
              icon={<Clock strokeWidth={1.8} />}
              title={t("Live EPG")}
              body={t("Now-playing and a seven-day guide when your provider supplies it.")}
            />
          </>
        )}
        <Feature
          icon={<MonitorPlay strokeWidth={1.8} />}
          title={t("Built-in player")}
          body={t("Plays every format in its original quality, with menus for audio and subtitles.")}
        />
        <Feature
          icon={<ShieldCheck strokeWidth={1.8} />}
          title={t("Local only")}
          body={t("Credentials stored on this device. Nothing leaves your machine.")}
        />
      </div>
    </div>
  );
}

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-edge-soft bg-surface p-6 min-[144rem]:gap-3 min-[144rem]:p-8">
      <span className="mb-2 text-ink-muted [&_svg]:h-7 [&_svg]:w-7 min-[144rem]:[&_svg]:h-9 min-[144rem]:[&_svg]:w-9">{icon}</span>
      <h2 className="text-subtitle font-semibold text-ink min-[144rem]:text-heading">{title}</h2>
      <p className="text-pretty text-label leading-relaxed text-ink-muted min-[144rem]:text-subtitle">{body}</p>
    </div>
  );
}

type KindMeta = {
  id: PlaylistKind;
  label: string;
  blurb: string;
  icon: React.ReactNode;
};

const KIND_META: KindMeta[] = [
  {
    id: "m3u",
    label: "M3U playlist",
    blurb: "Direct .m3u or get.php URL with credentials baked in.",
    icon: <Tv size={18} strokeWidth={1.9} />,
  },
  {
    id: "xtream",
    label: "Xtream codes",
    blurb: "Server URL plus username and password.",
    icon: <Globe2 size={18} strokeWidth={1.9} />,
  },
  {
    id: "epg",
    label: "EPG / XMLTV only",
    blurb: "Standalone guide source to attach to existing playlists.",
    icon: <CalendarRange size={18} strokeWidth={1.9} />,
  },
];

function Form({
  onBack,
  onSave,
}: {
  onBack: () => void;
  onSave: (entry: PlaylistFormValue) => void;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PlaylistKind>("m3u");
  const [url, setUrl] = useState("");
  const [epgUrl, setEpgUrl] = useState("");
  const [server, setServer] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstFieldRef.current?.focus();
  }, [kind]);

  const pageRef = useRef<HTMLDivElement>(null);
  useEscape(true, onBack, pageRef);

  const canSave = (() => {
    if (kind === "m3u") return /^https?:\/\//i.test(url.trim());
    if (kind === "xtream") {
      return (
        /^https?:\/\//i.test(server.trim()) &&
        username.trim().length > 0 &&
        password.trim().length > 0
      );
    }
    return /^https?:\/\//i.test(epgUrl.trim());
  })();

  const submit = () => {
    if (!canSave) return;
    const value: PlaylistFormValue = {
      ...EMPTY_FORM,
      name: name.trim() || t(defaultName(kind)),
      kind,
      url: url.trim(),
      epgUrl: epgUrl.trim(),
      xtream: {
        server: server.trim().replace(/\/+$/, ""),
        username: username.trim(),
        password: password.trim(),
      },
    };
    onSave(value);
  };

  const enter = (e: React.KeyboardEvent) => e.key === "Enter" && submit();

  return (
    <div
      ref={pageRef}
      className="grid min-h-full content-center items-start gap-x-[clamp(32px,5vw,120px)] gap-y-8 px-gutter py-8 md:grid-cols-2"
    >
      <div className="flex flex-col gap-6">
        <button onClick={onBack} className="btn group self-start">
          <ArrowLeft
            size={16}
            strokeWidth={2.4}
            className="dir-icon transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5"
          />
          {t("Back")}
        </button>
        <header className="flex flex-col gap-3">
          <h1 className="page-title text-ink">{t("Connect your provider.")}</h1>
          <p className="text-field leading-relaxed text-ink-muted">
            {t("Pick how you authenticate. Everything is stored locally.")}
          </p>
        </header>

        <div className="flex flex-col gap-3">
          {KIND_META.map((k) => {
            const selected = kind === k.id;
            return (
              <button
                key={k.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setKind(k.id)}
                className={`flex items-center gap-4 rounded-xl border px-5 py-4 text-start transition-colors ${
                  selected ? "border-ink/40 bg-elevated" : "border-edge-soft bg-surface hover:border-edge hover:bg-elevated"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    selected ? "bg-ink text-canvas" : "bg-raised text-ink-muted"
                  }`}
                >
                  {k.icon}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-field font-semibold text-ink">{t(k.label)}</span>
                  <span className="text-body text-ink-muted">{t(k.blurb)}</span>
                </span>
                <span
                  className={`h-4 w-4 shrink-0 rounded-full border ${selected ? "border-[5px] border-ink" : "border-edge"}`}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-5 rounded-xl border border-edge-soft bg-surface p-6 lg:p-8">
        <Field
          label={t("Display name")}
          hint={t("Optional")}
          value={name}
          onChange={setName}
          placeholder={t(defaultName(kind))}
          onKeyDown={enter}
        />

        {kind === "m3u" && (
          <>
            <Field
              ref={firstFieldRef}
              label={t("Playlist URL")}
              type="url"
              value={url}
              onChange={setUrl}
              placeholder="https://example.com/get.php?username=…&password=…&type=m3u_plus"
              onKeyDown={enter}
            />
            <Field
              label={t("EPG URL")}
              hint={t("Optional")}
              type="url"
              value={epgUrl}
              onChange={setEpgUrl}
              placeholder="https://example.com/xmltv.php?username=…&password=…"
              onKeyDown={enter}
            />
          </>
        )}

        {kind === "xtream" && (
          <>
            <Field
              ref={firstFieldRef}
              label={t("Server URL")}
              type="url"
              value={server}
              onChange={setServer}
              placeholder="https://example-iptv.com:8080"
              onKeyDown={enter}
            />
            <div className="grid grid-cols-2 gap-4">
              <Field
                label={t("Username")}
                type="login"
                value={username}
                onChange={setUsername}
                placeholder="user12345"
                autoComplete="off"
                onKeyDown={enter}
              />
              <Field
                label={t("Password")}
                type="password"
                value={password}
                onChange={setPassword}
                placeholder="••••••••"
                autoComplete="new-password"
                onKeyDown={enter}
              />
            </div>
          </>
        )}

        {kind === "epg" && (
          <Field
            ref={firstFieldRef}
            label={t("EPG / XMLTV URL")}
            type="url"
            value={epgUrl}
            onChange={setEpgUrl}
            placeholder="https://example.com/epg.xml"
            onKeyDown={enter}
          />
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button onClick={onBack} className="btn btn-lg btn-quiet">
            {t("Cancel")}
          </button>
          <button disabled={!canSave} onClick={submit} className="btn btn-lg btn-primary disabled:cursor-not-allowed">
            {t("Save and continue")}
            <ArrowRight size={16} strokeWidth={2.4} className="dir-icon" />
          </button>
        </div>

        <p className="border-t border-edge-soft pt-5 text-caption leading-relaxed text-ink-subtle">
          {t(
            "Stored locally on this device. Credentials never leave your machine. If a channel fails to play, your provider may rate-limit shared accounts: refresh the playlist or check with them.",
          )}
        </p>
      </div>
    </div>
  );
}

function defaultName(kind: PlaylistKind): string {
  if (kind === "xtream") return "Xtream provider";
  if (kind === "epg") return "EPG source";
  return "My playlist";
}

function Field({
  label,
  hint,
  type = "text",
  onChange,
  ...input
}: {
  label: string;
  hint?: string;
  type?: "text" | "login" | "password" | "url";
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<"input">, "type" | "onChange">) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-baseline gap-2 text-label font-semibold text-ink-muted">
        {label}
        {hint && <span className="text-caption font-normal text-ink-subtle">{hint}</span>}
      </span>
      <input
        {...input}
        type={type === "login" ? "text" : type}
        onChange={(e) => onChange(e.target.value)}
        className="field w-full"
        {...(type !== "text" && { dir: "ltr", spellCheck: false })}
      />
    </label>
  );
}
