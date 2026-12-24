import { Github } from "lucide-react";
import { useState } from "react";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { openUrl } from "@/lib/window";
import { Section, ToggleRow } from "./shared";
import { SubtitleStylePanel } from "./player-panel";
import { subtitleNotes } from "./conflicts";
import { LanguagesPicker } from "./streaming-panel";
import { ALL_LANGUAGE_NAMES } from "@/lib/subtitles/language";

const IMAGE_LANG_OPTIONS = ["Original", ...ALL_LANGUAGE_NAMES];

export function LanguagePanel() {
  const { settings, update } = useSettings();
  const t = useT();
  const notes = subtitleNotes(settings);
  const [blockDraft, setBlockDraft] = useState(settings.trackBlockWords.join(", "));
  return (
    <>
    <Section
      title={t("Subtitle languages")}
      subtitle={t("When playback starts, Harbor automatically finds and loads a subtitle in one of these languages, so you never have to search by hand. The first available match wins, so put your main language first.")}
    >
      <LanguagesPicker
        value={settings.preferredSubLangs}
        pinned="Arabic"
        onChange={(langs) => update({ preferredSubLangs: langs })}
      />
      <ToggleRow
        label={t("Start with subtitles off")}
        sub={t("Harbor still finds and loads subtitles so they're one click away in the player, it just won't turn them on automatically.")}
        lockReason={t("Subtitles always start on in this Arabic edition. Turn them off in the player and Harbor remembers it for that title.")}
        value={settings.subtitlesOffByDefault}
        onChange={(v) => update({ subtitlesOffByDefault: v })}
      />
      <ToggleRow
        label={t("Prefer embedded subtitles")}
        sub={t("When the file ships its own subtitle track, keep it selected instead of switching to a downloaded one. Embedded tracks are usually the best synced.")}
        note={notes.embedded && t(notes.embedded)}
        value={settings.preferEmbeddedSubs}
        onChange={(v) => update({ preferEmbeddedSubs: v })}
      />
      <ToggleRow
        label={t("Forced subs with native audio")}
        sub={t("When the audio already matches your subtitle language, pick a forced track (foreign dialogue and signs only) instead of full subtitles. If the file has no forced track, subtitles stay off.")}
        note={notes.forced && t(notes.forced)}
        value={settings.forcedSubsWhenNativeAudio}
        onChange={(v) => update({ forcedSubsWhenNativeAudio: v })}
      />
      <ToggleRow
        label={t("Upgrade subtitles when better ones load")}
        sub={t("Downloaded subtitles can arrive a moment after playback starts. Leave this off to keep whatever subtitle is already showing; turn it on to switch to the best language match as soon as it loads.")}
        lockReason={t("Always on in this Arabic edition, so the Arabic subtitle shows as soon as it arrives.")}
        forced
        value={settings.subtitleAutoUpgrade}
        onChange={(v) => update({ subtitleAutoUpgrade: v })}
      />
      <ToggleRow
        label={t("Choose subtitles before playback")}
        sub={t("After you pick a source, show a subtitle picker so you can set the exact track and language before the video starts. Off by default, Harbor keeps picking one for you automatically.")}
        note={notes.preselect && t(notes.preselect)}
        value={settings.subtitlePreselect}
        onChange={(v) => update({ subtitlePreselect: v })}
      />
      <ToggleRow
        label={t("Fix subtitle timing automatically")}
        sub={t("Harbor compares the subtitle with the sound and moves it when it runs early or late, except in torrents streamed directly.")}
        value={settings.subtitleAutoSync}
        onChange={(v) => update({ subtitleAutoSync: v })}
      />
      <ToggleRow
        label={t("Subtitles from OpenSubtitles")}
        sub={t("Searches the free OpenSubtitles library when a title starts.")}
        value={settings.subProvidersEnabled.opensubtitles}
        onChange={(v) => update({ subProvidersEnabled: { ...settings.subProvidersEnabled, opensubtitles: v } })}
      />
      <ToggleRow
        label={t("Subtitles from your add-ons")}
        sub={t("Also asks the add-ons you installed that offer subtitles.")}
        value={settings.subProvidersEnabled.addons}
        onChange={(v) => update({ subProvidersEnabled: { ...settings.subProvidersEnabled, addons: v } })}
      />
      <div className="flex flex-col gap-1.5 pt-1">
        <p className="text-label font-medium text-ink">{t("Never auto-select tracks containing")}</p>
        <p className="text-body text-ink-muted">
          {t("Comma-separated words. Audio or subtitle tracks whose name matches any of these are skipped during automatic selection. You can still pick them by hand in the player.")}
        </p>
        <input
          type="text"
          value={blockDraft}
          onChange={(e) => {
            setBlockDraft(e.target.value);
            update({
              trackBlockWords: e.target.value
                .split(",")
                .map((w) => w.trim())
                .filter(Boolean),
            });
          }}
          placeholder={t("commentary, descriptive")}
          className="field w-full max-w-[340px]"
        />
      </div>
    </Section>

    <Section
      title={t("Subtitle style")}
      subtitle={t("How subtitles look during playback. Live preview below.")}
    >
      <SubtitleStylePanel />
    </Section>

    <Section
      title={t("Image languages")}
      subtitle={t("Posters, logos, and title art load in the first available language from this list, falling back down the order. \"Original\" uses the title's own language. Put your main language first. Needs a TMDB key.")}
    >
      <LanguagesPicker
        value={settings.tmdbImageLangs}
        onChange={(langs) => update({ tmdbImageLangs: langs })}
        options={IMAGE_LANG_OPTIONS}
        placeholder={t("Search languages")}
      />
    </Section>

    <Section
      title={t("Audio languages")}
      subtitle={t("When a release ships multiple audio tracks, Harbor selects the first match from this list.")}
    >
      <LanguagesPicker
        value={settings.preferredAudioLangs}
        onChange={(langs) => update({ preferredAudioLangs: langs })}
      />
    </Section>

    <Section
      title={t("Preferred languages")}
      subtitle={t("Streams in these languages rank first. Toggle below to drop everything else.")}
    >
      <LanguagesPicker
        value={settings.preferredLanguages}
        onChange={(langs) => update({ preferredLanguages: langs })}
      />
      <ToggleRow
        label={t("Only show streams in my languages")}
        sub={t("Hides sources that name a language other than yours. The ones that don't say, and multi-audio ones, stay. If nothing is left, all of them show.")}
        value={settings.requirePreferredLanguage}
        onChange={(v) => update({ requirePreferredLanguage: v })}
      />
      <div className="mt-2 flex flex-col gap-3 rounded-xl bg-surface p-5 min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:justify-between">
        <p className="text-body text-ink-muted min-[1100px]:max-w-[480px]">
          {t("Heads up: Harbor was built in English. Multi-language support is partial, so your addons usually catch what Harbor's own filters miss. If you speak another language and want to help fill the gaps, the source is open.")}
        </p>
        <button
          onClick={() => openUrl("https://github.com/harborstremio/harbor")}
          className="btn btn-sm shrink-0 self-start"
        >
          <Github size={13} strokeWidth={2.2} />
          {t("Contribute on GitHub")}
        </button>
      </div>
    </Section>
    </>
  );
}
