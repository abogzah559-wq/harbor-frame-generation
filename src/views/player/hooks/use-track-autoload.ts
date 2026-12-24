import { useEffect, useRef, useState, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { PlayerBridge, PlayerSnapshot, PlayerSource } from "@/lib/player/bridge";
import { langScore, normalizeLang, pickBestTrack } from "@/lib/subtitles/language";
import { arabicOwnsScreen } from "@/lib/subtitles/ai/live";
import { onSubsSignal, sendSubsSignal, subsHeld } from "@/lib/subtitles/ai/state";
import { isArabicTrack } from "@/lib/subtitles/ai/tracks";
import type { SubResult } from "@/lib/subtitles/types";
import { searchSubtitles } from "@/lib/subtitles/search";
import { readPlayerPrefs } from "@/lib/player-prefs";
import { tmdbImdbId } from "@/lib/providers/tmdb";
import type { Addon } from "@/lib/addons";
import { gatherSubtitleAddons } from "@/lib/subtitles/addon-source";
import type { PlayerSrc } from "@/lib/view";
import type { Settings } from "@/lib/settings";
import { startChoice } from "../viewer-subtitle";
import { useViewerPick } from "./use-viewer-pick";

export function useTrackAutoload(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  src: PlayerSrc;
  title: string;
  loaded: PlayerSource | null;
  snap: PlayerSnapshot;
  engine: "html5" | "mpv";
  settings: Settings;
  authKey: string | null;
}) {
  const { bridgeRef, src, title, loaded, snap, engine, settings, authKey } = params;
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;

  const [resolvedImdbId, setResolvedImdbId] = useState<string | null>(null);
  const [resolvedImdbVerified, setResolvedImdbVerified] = useState(false);
  const [resolutionSettled, setResolutionSettled] = useState(false);
  useEffect(() => {
    setResolvedImdbId(null);
    setResolvedImdbVerified(false);
    setResolutionSettled(false);
    if (src.imdbId) {
      setResolvedImdbId(src.imdbId);
      setResolvedImdbVerified(src.imdbIdVerified === true);
      setResolutionSettled(true);
      return;
    }
    const raw = src.meta.id ?? "";
    if (raw.startsWith("tt")) {
      setResolvedImdbId(raw);
      setResolvedImdbVerified(true);
      setResolutionSettled(true);
      return;
    }
    if (!settings.tmdbKey) {
      setResolutionSettled(true);
      return;
    }
    let cancelled = false;
    tmdbImdbId(settings.tmdbKey, raw)
      .then((id) => {
        if (cancelled) return;
        setResolvedImdbId(id);
        setResolvedImdbVerified(!!id);
        setResolutionSettled(true);
      })
      .catch(() => {
        if (!cancelled) setResolutionSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [src.imdbId, src.imdbIdVerified, src.meta.id, settings.tmdbKey]);

  const userAddonsRef = useRef<Addon[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    gatherSubtitleAddons(authKey)
      .then((a) => {
        if (!cancelled) userAddonsRef.current = a;
      })
      .catch(() => {
        if (!cancelled) userAddonsRef.current = [];
      });
    return () => {
      cancelled = true;
    };
  }, [authKey]);

  const autoTrackKeyRef = useRef<string | null>(null);
  const prefsAppliedRef = useRef<string | null>(null);
  const autoSubIdRef = useRef<string | null>(null);
  const [round, setRound] = useState(0);
  const pick = useViewerPick({
    bridgeRef,
    title,
    loaded,
    snap,
    onAutomatic: () => {
      autoSubIdRef.current = autoTrackKeyRef.current = null;
      setRound((n) => n + 1);
    },
  });

  /** A file that is opened again gets the subtitles found the first time. */
  const searchRef = useRef<{ key: string; results: Promise<SubResult[]> } | null>(null);
  const addedForRef = useRef<PlayerSource | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (!resolvedImdbId) {
      if (resolutionSettled) sendSubsSignal({ type: "searched", url: loaded.url });
      return;
    }
    if (snap.audioTracks.length === 0 && snap.durationSec === 0) return;
    if (addedForRef.current === loaded) return;
    addedForRef.current = loaded;
    const key = `${resolvedImdbId}|${src.episode?.season ?? ""}|${src.episode?.episode ?? ""}|${loaded.url}`;
    const subIsAnime =
      !!src.meta.id?.startsWith("kitsu:") ||
      !!src.meta.id?.startsWith("mal:") ||
      (src.meta.genres ?? []).some((g) => g.toLowerCase() === "anime");
    const rawLangs = resolveLangPreference(
      settings.preferredSubLangs,
      settings.preferredLanguages,
    );
    const langs = rawLangs.filter((l) => subIsAnime || !isJapanese(l));
    // Something to translate from when there is no Arabic.
    if (settings.aiAutoTranslate && langScore("en", langs) < 0) langs.push("English");
    const current = () => loadedRef.current === loaded;
    const searched = () => {
      if (current()) sendSubsSignal({ type: "searched", url: loaded.url });
    };
    const enabled = settings.subProvidersEnabled ?? {};
    const search = async () => {
      console.info("[subs/autoload] starting", {
        imdbId: resolvedImdbId,
        season: src.episode?.season,
        episode: src.episode?.episode,
        langs,
      });
      const { videoHash, videoSize } = settings.subtitleAutoSync
        ? await resolveVideoHash(loaded, src)
        : {};
      if (videoHash) console.info(`[subs/autoload] moviehash ${videoHash} (${videoSize})`);
      return searchSubtitles(
        {
          imdbId: resolvedImdbId,
          stremioId: src.meta.id,
          type: src.meta.type === "series" ? "series" : "movie",
          season: src.episode?.season,
          episode: src.episode?.episode,
          langs,
          videoHash,
          videoSize,
          filename: src.streamRef?.parsedTitle ?? src.streamRef?.title ?? undefined,
        },
        {
          providers: {
            wyzie: enabled.wyzie ?? true,
            addons: enabled.addons ?? true,
            opensubtitles: enabled.opensubtitles ?? true,
          },
          addons: userAddonsRef.current ?? [],
          preferredLangs: langs,
          streamHints: {
            release: src.streamRef?.title ?? src.streamRef?.parsedTitle ?? null,
            source: src.streamRef?.source ?? null,
            resolution: src.streamRef?.resolution ?? null,
          },
        },
      );
    };
    void (async () => {
      if (searchRef.current?.key !== key) searchRef.current = { key, results: search() };
      const results = await searchRef.current.results.catch((e) => {
        searchRef.current = null;
        throw e;
      });
      console.info(`[subs/autoload] search returned ${results.length} subs`);
      const b = bridgeRef.current;
      if (!b) {
        console.warn("[subs/autoload] no bridge ready, skipping");
        return;
      }
      const matches = results.filter((r) => langScore(r.lang ?? "", langs) >= 0);
      console.info(`[subs/autoload] ${matches.length} match preferred langs`);
      const arabicComing = matches.some((r) => normalizeLang(r.lang) === "ar");
      const perLang = new Map<string, number>();
      const maxForLang = (lang: string) => (langScore(lang, langs) > 0 ? 25 : 6);
      let attempted = 0;
      let added = 0;
      for (const r of matches) {
        const k = (r.lang ?? "und").toLowerCase();
        const n = perLang.get(k) ?? 0;
        if (n >= maxForLang(r.lang ?? "")) continue;
        perLang.set(k, n + 1);
        if (!current()) return; // another file is open by now
        if (pick.brings(r.url)) continue;
        attempted++;
        const ok = await b.addSubtitle(r.url, r.lang, labelForTrack(r), false);
        if (ok) added++;
        if (added === 1 && !arabicComing) searched();
      }
      console.info(
        `[subs/autoload] ${added}/${attempted} subs added (selection handled by priority effect)`,
      );
    })().finally(searched);
  }, [
    engine,
    resolvedImdbId,
    resolutionSettled,
    src.episode?.season,
    src.episode?.episode,
    loaded,
    snap.audioTracks.length,
    snap.durationSec,
    snap.subtitleTracks,
    settings,
  ]);

  useEffect(() => {
    autoSubIdRef.current = autoTrackKeyRef.current = null;
  }, [loaded]);

  // Tracks that came while the viewer was adding or editing one are looked at after that.
  useEffect(
    () =>
      onSubsSignal((s) => {
        if (s.type === "hold" && !subsHeld() && autoTrackKeyRef.current === null) setRound((n) => n + 1);
      }),
    [],
  );

  const subsOff = () => {
    const choice = readPlayerPrefs(src.meta.id)?.subChoice;
    return choice ? choice === "off" : settings.subtitlesOffByDefault && !pick.pressed();
  };

  const preselectAppliedRef = useRef<PlayerSource | null>(null);
  useEffect(() => {
    const choice = startChoice(src, settings.aiAutoTranslate);
    if (!choice || !loaded || pick.pressed()) return;
    if (snap.audioTracks.length === 0 && snap.subtitleTracks.length === 0 && snap.durationSec === 0) return;
    if (preselectAppliedRef.current === loaded) return;
    preselectAppliedRef.current = loaded;
    if (choice.off) {
      if (snap.subtitleTracks.some((t) => t.selected)) bridgeRef.current?.setSubtitleTrack(null);
      return;
    }
    if (choice.url) {
      void bridgeRef.current?.addSubtitle(choice.url, choice.lang, choice.title, true);
    }
  }, [loaded, src.subtitlePreselect, settings.aiAutoTranslate, snap.audioTracks.length, snap.subtitleTracks, snap.durationSec, bridgeRef]);
  useEffect(() => {
    if (!loaded) return;
    const subIdSig = snap.subtitleTracks.map((t) => t.id).join(",");
    const audioIdSig = snap.audioTracks.map((t) => t.id).join(",");
    const key = `${audioIdSig}|${subIdSig}`;
    if (autoTrackKeyRef.current === key) return;
    if (snap.audioTracks.length === 0 && snap.subtitleTracks.length === 0) return;
    autoTrackKeyRef.current = subsHeld() ? null : key;
    bridgeRef.current?.setAudioNormalize(settings.audioNormalize);
    bridgeRef.current?.setAudioProfile?.(settings.audioProfile);
    bridgeRef.current?.setAudioDevice?.(settings);

    const prefs = readPlayerPrefs(src.meta.id);
    const isAnime =
      !!src.meta.id?.startsWith("kitsu:") ||
      !!src.meta.id?.startsWith("mal:") ||
      (src.meta.genres ?? []).some((g) => g.toLowerCase() === "anime");
    const stripJaForNonAnime = (langs: string[]) =>
      isAnime ? langs : langs.filter((l) => !isJapanese(l));
    const baseAudio = stripJaForNonAnime(
      resolveLangPreference(settings.preferredAudioLangs, settings.preferredLanguages),
    );
    const baseSub = stripJaForNonAnime(
      resolveLangPreference(settings.preferredSubLangs, settings.preferredLanguages),
    );
    const audioLangs = prefs?.audioLang
      ? [prefs.audioLang, ...baseAudio.filter((l) => l !== prefs.audioLang)]
      : baseAudio;
    const subLangs = prefs?.subLang && prefs.subChoice === "own"
      ? [prefs.subLang, ...baseSub.filter((l) => l !== prefs.subLang)]
      : baseSub;

    const allow = <T extends { title?: string; label?: string }>(tracks: T[]): T[] => {
      const words = blockWords(settings);
      if (words.length === 0) return tracks;
      const kept = tracks.filter((t) => !trackMatchesWords(t, words));
      return kept.length > 0 ? kept : tracks;
    };

    let effAudio: (typeof snap.audioTracks)[number] | null = null;
    if (snap.audioTracks.length > 0) {
      const want = pickBestTrack(allow(snap.audioTracks), audioLangs);
      const cur = snap.audioTracks.find((t) => t.selected) ?? null;
      effAudio = want ?? cur;
      if (want && (!cur || cur.id !== want.id)) bridgeRef.current?.setAudioTrack(want.id);
    }
    if (pick.track() || subsHeld()) {
      // The viewer's own choice stays.
    } else if (subsOff()) {
      if (snap.subtitleTracks.some((t) => t.selected)) bridgeRef.current?.setSubtitleTrack(null);
    } else if (!pick.made() && (pick.pressed() || !startChoice(src, settings.aiAutoTranslate)) && snap.subtitleTracks.length > 0 && subLangs.length > 0) {
      const current = snap.subtitleTracks.find((t) => t.selected) ?? null;
      const userPicked =
        current != null && autoSubIdRef.current != null && current.id !== autoSubIdRef.current;
      const lockedToAuto =
        current != null && autoSubIdRef.current != null && !settings.subtitleAutoUpgrade;
      if (!userPicked && !lockedToAuto) {
        const nativeAudio =
          settings.forcedSubsWhenNativeAudio &&
          effAudio != null &&
          langScore(effAudio.lang ?? "", subLangs) >= 0;
        const best = nativeAudio
          ? (snap.subtitleTracks
            .filter(isForcedTrack)
            .sort(
              (a, b) => langScore(b.lang ?? "", subLangs) - langScore(a.lang ?? "", subLangs),
            )[0] ?? null)
          : pickDesiredSub(allow(snap.subtitleTracks), subLangs, settings.preferEmbeddedSubs);
        // Arabic is on its way: no other language in the meantime.
        const want = best && arabicOwnsScreen() && !isArabicTrack(best) ? null : best;
        if (want) {
          if (want.id !== current?.id) bridgeRef.current?.setSubtitleTrack(want.id);
          autoSubIdRef.current = want.id;
        }
      }
    }

    if (prefs && prefsAppliedRef.current !== src.meta.id) {
      prefsAppliedRef.current = src.meta.id;
      if (typeof prefs.rate === "number" && prefs.rate !== snap.rate) {
        bridgeRef.current?.setRate(prefs.rate);
      }
      if (typeof prefs.subDelaySec === "number" && prefs.subDelaySec !== snap.subDelaySec) {
        bridgeRef.current?.setSubDelay(prefs.subDelaySec);
      }
    }
  }, [engine, loaded, src.meta.id, snap.audioTracks, snap.subtitleTracks, snap.rate, snap.subDelaySec, settings, round]);

  useEffect(() => {
    if (pick.track() || subsHeld() || !subsOff()) return;
    const selected = snap.subtitleTracks.find((t) => t.selected);
    if (selected) bridgeRef.current?.setSubtitleTrack(null);
  }, [src.meta.id, snap.subtitleTracks, settings]);

  return { resolvedImdbId, resolvedImdbVerified, resolutionSettled };
}

export function blockWords(s: Settings): string[] {
  return (s.trackBlockWords ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean);
}

export function trackMatchesWords(t: { title?: string; label?: string }, words: string[]): boolean {
  const hay = `${t.title ?? ""} ${t.label ?? ""}`.toLowerCase();
  return words.some((w) => hay.includes(w));
}

function isForcedTrack(t: { title?: string; label?: string }): boolean {
  return /\bforced\b/i.test(`${t.title ?? ""} ${t.label ?? ""}`);
}

function sourceRank(t: { external?: boolean; title?: string; label?: string }, preferEmbedded: boolean): number {
  if (!t.external) return preferEmbedded ? 3 : 0;
  const text = `${t.title ?? ""} ${t.label ?? ""}`.toLowerCase();
  if (text.includes("opensubtitles")) return 1;
  return 2;
}

function pickDesiredSub<
  T extends { id: string; lang?: string; default?: boolean; external?: boolean; title?: string; label?: string },
>(tracks: T[], subLangs: string[], preferEmbedded: boolean): T | null {
  const matching = tracks.filter((t) => !isForcedTrack(t) && langScore(t.lang ?? "", subLangs) >= 0);
  if (matching.length > 0) {
    matching.sort((a, b) => {
      const la = langScore(a.lang ?? "", subLangs);
      const lb = langScore(b.lang ?? "", subLangs);
      if (la !== lb) return lb - la;
      const ra = sourceRank(a, preferEmbedded);
      const rb = sourceRank(b, preferEmbedded);
      if (ra !== rb) return rb - ra;
      return (b.default ? 1 : 0) - (a.default ? 1 : 0);
    });
    return matching[0];
  }
  if (preferEmbedded) {
    const embedded = tracks.filter((t) => !t.external && !isForcedTrack(t));
    return embedded.find((t) => t.default) ?? embedded[0] ?? null;
  }
  return null;
}

function resolveLangPreference(
  primary: string[] | undefined,
  fallback: string[] | undefined,
): string[] {
  if (primary && primary.length > 0) return primary;
  if (fallback && fallback.length > 0) return fallback;
  return ["English"];
}

function isJapanese(lang: string): boolean {
  const l = lang.trim().toLowerCase();
  return l === "ja" || l === "jpn" || l === "jp" || l === "japanese";
}

function isLoopback(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/i.test(url);
}

function raceTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    p,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

async function resolveVideoHash(
  file: PlayerSource,
  src: PlayerSrc,
): Promise<{ videoHash?: string; videoSize?: number }> {
  if (isLoopback(file.url)) return {};
  if (!file.url || file.url.startsWith("blob:")) return {};
  try {
    const mh = await raceTimeout(
      invoke<{ hash: string; size: number }>("compute_moviehash", {
        url: file.url,
        headers: file.headers,
        size: (file.url === src.url && src.streamRef?.size) || undefined,
      }),
      1800,
    );
    if (mh?.hash) return { videoHash: mh.hash, videoSize: mh.size };
  } catch {
    return {};
  }
  return {};
}

function labelForTrack(r: { title?: string; source: string; release?: string | null }): string {
  const sourceLabel =
    r.source === "opensubtitles"
      ? "OpenSubtitles"
      : r.source === "wyzie"
        ? "Wyzie"
        : r.source === "addon"
          ? r.title || "Addon"
          : r.source;
  const release = r.release?.trim();
  if (release && release !== r.title) {
    return `${sourceLabel} · ${release}`;
  }
  if (r.title && r.title !== sourceLabel && r.source !== "addon") {
    return `${sourceLabel} · ${r.title}`;
  }
  return sourceLabel;
}
