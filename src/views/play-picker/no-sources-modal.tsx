import type { Meta } from "@/lib/cinemeta";
import { useView } from "@/lib/view";
import { t } from "@/lib/i18n";

export function NoSourcesConfiguredModal({ meta }: { meta: Meta }) {
  const { goBack, setView, openSettings } = useView();
  const title = meta.name ?? t("this title");
  return (
    <main role="dialog" aria-modal="true" className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-black px-6">
      <div className="w-full max-w-md rounded-xl bg-elevated p-8 ring-1 ring-edge-soft">
        <p className="text-caption font-semibold text-ink-subtle">
          {t("Harbor")}
        </p>
        <h2 className="mt-3 text-title font-semibold leading-tight text-ink">
          {t("No streaming sources yet")}
        </h2>
        <p className="mt-3 text-label leading-relaxed text-ink-muted">
          {t("Harbor needs at least one streaming source before it can play {name}. Pick one of the options below to get set up.", { name: title })}
        </p>
        <ul className="mt-3 space-y-1.5 text-label leading-relaxed text-ink-muted">
          <li>· {t("Install a stream addon (Torrentio, Comet, MediaFusion).")}</li>
          <li>· {t("Add a debrid key (TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link).")}</li>
        </ul>
        <div className="mt-7 flex flex-col gap-2.5">
          <button
            onClick={() => setView("addons")}
            className="btn btn-primary"
          >
            {t("Browse addons")}
          </button>
          <button
            onClick={() => openSettings("streaming")}
            className="btn"
          >
            {t("Open settings")}
          </button>
          <button
            onClick={goBack}
            className="mt-1 text-body text-ink-subtle transition-colors hover:text-ink-muted"
          >
            {t("Back")}
          </button>
        </div>
      </div>
    </main>
  );
}
