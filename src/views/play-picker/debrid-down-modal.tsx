import type { Meta } from "@/lib/cinemeta";
import { t } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";
import { PickerDialog } from "./picker-dialog";

export function DebridDownModal({
  meta,
  episode,
  onTryAgain,
  onBack,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  onTryAgain: () => void;
  onBack: () => void;
}) {
  return (
    <PickerDialog
      meta={meta}
      episode={episode}
      title={t("Your debrid service can't process this right now.")}
      text={t("Stremio hits the same wall when this happens. Real-Debrid, TorBox, AllDebrid and Premiumize all have brief outages where they stop returning links. Wait a few minutes and try again, or check the service's status page.")}
      onClose={onBack}
      actions={
        <>
          <button type="button" onClick={onTryAgain} className="btn btn-primary">
            {t("Try again")}
          </button>
          <button type="button" onClick={onBack} className="btn btn-glass">
            {t("Back")}
          </button>
        </>
      }
    />
  );
}
