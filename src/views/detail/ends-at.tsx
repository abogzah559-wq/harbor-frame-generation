import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { formatDate, runtimeMinutes } from "@/lib/i18n/format";
import { readResumeMs } from "@/lib/resume";

/** When a film would be over if it were started now, from where it was left. */
export function EndsAt({ runtime, metaId }: { runtime: string | number | null | undefined; metaId: string }) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const length = runtimeMinutes(runtime) * 60_000;
  if (!length) return null;
  const seen = readResumeMs(metaId);
  const left = seen < length ? length - seen : length;
  return (
    <span data-ends-at className="text-ink-muted" title={t("If you start now")}>
      {t("Ends at {time}", { time: formatDate(now + left, { hour: "numeric", minute: "2-digit" }) })}
    </span>
  );
}
