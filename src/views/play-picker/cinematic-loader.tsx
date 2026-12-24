import { t } from "@/lib/i18n";
import type { Meta } from "@/lib/cinemeta";
import { LoaderTitle } from "@/components/loader-title";

export function CinematicLoader({ meta }: { meta: Meta }) {
  return (
    <div className="flex flex-col items-center gap-8 py-24">
      <LoaderTitle meta={meta} />
      <p className="text-caption font-semibold text-ink-subtle">
        {t("Searching streams")}
      </p>
    </div>
  );
}
