import type { Meta } from "@/lib/cinemeta";
import { useView, type PlayEpisode } from "@/lib/view";
import { openUrl } from "@/lib/window";
import { t } from "@/lib/i18n";
import { episodeLabel } from "@/lib/i18n/format";
import { PickerDialog } from "./picker-dialog";

export function AutoExhaustedModal({
  meta,
  episode,
  triedCount,
  notInSources,
  onBrowseManually,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  triedCount: number;
  /** The sources work, but have other episodes. */
  notInSources: boolean;
  onBrowseManually: () => void;
}) {
  const { goBack } = useView();
  const title = meta.name ?? "this title";
  const epSuffix = episode
    ? ` ${episodeLabel(episode.imdbSeason ?? episode.season, episode.imdbEpisode ?? episode.episode)}`
    : "";
  const name = `${meta.name ?? t("this title")}${epSuffix}`;
  const subject = `Harbor: no working stream for ${title}${epSuffix}`;
  const body =
    `Title: ${title}${epSuffix}\n` +
    `IMDb: ${meta.id ?? ""}\n` +
    `Streams tried: ${triedCount}\n` +
    `\nWhat happened: Harbor could not find a working stream automatically.\n` +
    `\n(Add any extra detail here)`;
  const mailto = `mailto:bugs@harbor.site?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <PickerDialog
      meta={meta}
      episode={episode}
      title={t("We could not find a working stream")}
      text={
        notInSources
          ? t("The sources found for {name} do not have this episode. Browse them and pick another one.", { name })
          : t("Harbor checked every available source for {name} and none of them played. The most common reasons:", { name })
      }
      points={
        notInSources
          ? undefined
          : [
              t("A debrid key (TorBox, Real-Debrid, etc.) is missing or expired."),
              t("No stream addon is installed yet (Torrentio, MediaFusion, Comet)."),
              t("This title is too new and no source has it cached yet."),
            ]
      }
      onClose={goBack}
      actions={
        <>
          <button type="button" onClick={onBrowseManually} className="btn btn-primary">
            {t("Browse streams manually")}
          </button>
          <button type="button" onClick={() => openUrl(mailto)} className="btn btn-glass">
            {t("Send a bug report")}
          </button>
          <button type="button" onClick={goBack} className="btn btn-glass">
            {t("Back")}
          </button>
        </>
      }
    />
  );
}
