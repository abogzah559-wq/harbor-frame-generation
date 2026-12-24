import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSettings } from "@/lib/settings";
import { letterboxdName } from "@/lib/letterboxd/reviews";
import { openUrl } from "@/lib/window";
import { useT, t as uiText } from "@/lib/i18n";
import { Section, SettingRow, ToggleRow } from "./shared";

export function LetterboxdPanel() {
  const t = useT();
  const { settings, update } = useSettings();
  const lb = settings.letterboxd;

  // What is being typed is kept here until it rests, or until the page closes
  const [draft, setDraft] = useState<string | null>(null);
  const save = useRef(() => {});
  save.current = () => {
    if (draft === null) return;
    const username = letterboxdName(draft);
    if (username === null) return;
    if (username !== lb.username) update({ letterboxd: { ...lb, username } });
    setDraft(null);
  };
  useEffect(() => {
    if (draft === null) return;
    const timer = window.setTimeout(() => save.current(), 700);
    return () => window.clearTimeout(timer);
  }, [draft]);
  useEffect(() => () => save.current(), []);

  return (
    <Section untitled title={t("Letterboxd")}>
      <ToggleRow
        label={t("Show Letterboxd reviews")}
        sub={t("Reviews from letterboxd.com on film pages.")}
        value={lb.enabled}
        onChange={(on) => update({ letterboxd: { ...lb, enabled: on } })}
      />

      {lb.enabled && (
        <>
          <div className="flex flex-col gap-2.5">
            <label htmlFor="letterboxd-username" className="text-label font-semibold text-ink-muted">
              {t("Letterboxd username")}
            </label>
            <input
              id="letterboxd-username"
              type="text"
              value={draft ?? lb.username}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => save.current()}
              placeholder={uiText("e.g. karsten_runquist")}
              spellCheck={false}
              autoComplete="off"
              className="field"
            />
            <p className="text-body text-ink-muted">
              {t("Optional. With it, film pages also show the reviews of your friends on Letterboxd.")}
            </p>
          </div>

          <ToggleRow
            label={t("Blur reviews by default")}
            sub={t("Reviews on film pages are blurred until you reveal them.")}
            value={!!settings.blurComments}
            onChange={(on) => update({ blurComments: on })}
          />
        </>
      )}

      <SettingRow
        label={t("Your Letterboxd lists")}
        sub={t("To have your watchlist and other lists in Harbor, get your own address at stremboxd.com and paste it in Addons.")}
      >
        <button onClick={() => openUrl("https://stremboxd.com")} className="btn">
          {t("Open the site")}
          <ExternalLink size={13} strokeWidth={2.2} />
        </button>
      </SettingRow>
    </Section>
  );
}
