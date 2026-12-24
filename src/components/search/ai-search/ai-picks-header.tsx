import type { AiProvider } from "@/lib/ai-models";
import { PROVIDER_NAME } from "@/lib/ai-models";
import { ProviderLogo } from "@/components/ai-provider-logo";
import { useT } from "@/lib/i18n";

export function AiPicksHeader({
  provider,
  label,
  count,
}: {
  provider: AiProvider;
  label: string;
  count: number;
}) {
  const t = useT();
  return (
    <div className="animate-ai-entrance mb-3 flex items-center gap-2.5">
      <ProviderLogo provider={provider} size={19} round />
      <span className="text-body font-semibold text-ink-subtle">
        {t("AI picks")}
      </span>
      <span className="text-body text-ink-subtle">
        {label} · {PROVIDER_NAME[provider]}
      </span>
      <span className="ms-auto text-body tabular-nums text-ink-subtle">{count}</span>
    </div>
  );
}
