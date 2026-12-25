import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { formatDate, runtimeMinutes } from "@/lib/i18n/format";
import { readResumeMs } from "@/lib/resume";
import { useSettings } from "@/lib/settings";

/** Stopped so close to the end, a film starts from the beginning again. */
const AT_THE_END_MS = 90_000;

/** When a film would be over if it were started now, from where it was left. */
export function EndsAt({ runtime, metaId }: { runtime: string | number | null | undefined; metaId: string }) {
  const t = useT();
  const { settings } = useSettings();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const length = runtimeMinutes(runtime) * 60_000;
  if (!length) return null;
  const seen = settings.resumePlayback ? readResumeMs(metaId) : 0;
  const left = seen < length - AT_THE_END_MS ? length - seen : length;
  return (
    <span data-ends-at className="text-ink-muted" title={t("If you start now")}>
      {t("Ends at {time}", { time: formatDate(now + left, { hour: "numeric", minute: "2-digit" }) })}
    </span>
  );
}
