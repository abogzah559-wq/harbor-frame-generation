import { useMemo, useState } from "react";
import { Tv } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import { isHydratableChannel } from "@/lib/iptv/channel-hydration";
import { useFavorites } from "@/lib/iptv/favorites";
import { useChannelHydration } from "@/views/live/hooks/use-channel-hydration";
import { formatTimeLabel } from "@/views/live/guide/guide-utils";
import { FavoriteButton } from "@/views/live/favorite-button";
import { HoverTooltip } from "@/components/hover-tooltip";
import type { EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { useT } from "@/lib/i18n";

export function CurrentChannelInfo({
  channel,
  current,
  now,
}: {
  channel: IptvChannel | null;
  current: EpgProgram | null;
  now: number;
}) {
  const hydrationNames = useMemo(() => {
    if (!channel) return [];
    if (!isHydratableChannel(channel)) return [];
    return [channel.name];
  }, [channel]);
  const hydrations = useChannelHydration(hydrationNames);
  const hydrated = channel ? hydrations.get(channel.name) ?? null : null;
  if (!channel) return null;
  return (
    <div className="relative flex h-[152px] min-w-0 flex-1 overflow-hidden rounded-xl border border-edge-soft bg-elevated">
      <Backdrop hydrated={hydrated} logo={channel.logo} />
      <div className="relative flex min-w-0 flex-1 items-center gap-5 px-5 py-4">
        <ChannelLogo channel={channel} hydrated={hydrated} />
        <Body channel={channel} current={current} hydrated={hydrated} now={now} />
      </div>
    </div>
  );
}

function Backdrop({
  hydrated,
  logo,
}: {
  hydrated: Meta | null;
  logo: string | null;
}) {
  const [errored, setErrored] = useState(false);
  const url = hydrated?.background || hydrated?.poster || logo;
  if (!url || errored) {
    return (
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-elevated to-canvas" />
    );
  }
  return (
    <>
      <img
        src={url}
        alt=""
        draggable={false}
        onError={() => setErrored(true)}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas/70 via-canvas/75 to-canvas/95 rtl:bg-gradient-to-l" />
    </>
  );
}

function ChannelLogo({
  channel,
  hydrated,
}: {
  channel: IptvChannel;
  hydrated: Meta | null;
}) {
  const [errored, setErrored] = useState(false);
  const url = hydrated?.poster || channel.logo;
  if (!url || errored) {
    return (
      <div className="flex h-[108px] w-[80px] shrink-0 items-center justify-center rounded-lg bg-raised text-ink-subtle">
        <Tv size={24} strokeWidth={1.7} />
      </div>
    );
  }
  const isPoster = !!hydrated?.poster;
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-raised ${
        isPoster ? "h-[108px] w-[80px]" : "h-[88px] w-[88px] p-3"
      }`}
    >
      <img
        src={url}
        alt=""
        draggable={false}
        onError={() => setErrored(true)}
        className={isPoster ? "h-full w-full object-cover" : "max-h-full max-w-full object-contain"}
      />
    </div>
  );
}

function Body({
  channel,
  current,
  hydrated,
  now,
}: {
  channel: IptvChannel;
  current: EpgProgram | null;
  hydrated: Meta | null;
  now: number;
}) {
  const t = useT();
  const title = hydrated?.name?.trim() || channel.name;
  const description = current?.description || hydrated?.description || null;
  const progress =
    current && now && current.endMs > current.startMs
      ? Math.max(0, Math.min(1, (now - current.startMs) / (current.endMs - current.startMs)))
      : null;
  const remainingMin =
    current && now ? Math.max(0, Math.round((current.endMs - now) / 60_000)) : null;
  const favorites = useFavorites();
  const isFav = favorites.has(channel.id);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="flex h-6 items-center gap-1.5 rounded-full bg-[#c8332d] px-2.5 text-caption font-semibold text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          {t("Live")}
        </span>
        {channel.group && (
          <span className="truncate text-body text-ink-muted">
            {t(channel.group)}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <HoverTooltip label={title} sublabel={channel.group} className="min-w-0">
          <h2 data-no-translate className="truncate text-title font-bold text-ink">{title}</h2>
        </HoverTooltip>
        <FavoriteButton
          active={isFav}
          onToggle={() => favorites.toggle(channel)}
          size={16}
          variant="inline"
        />
      </div>
      {current ? (
        <>
          <div className="flex items-center gap-2 text-field text-ink-muted">
            <span data-no-translate className="truncate font-semibold text-ink">{current.title}</span>
            <span className="text-ink-subtle">·</span>
            <span className="tabular-nums">
              {formatTimeLabel(current.startMs)} – {formatTimeLabel(current.endMs)}
            </span>
            {remainingMin != null && (
              <>
                <span className="text-ink-subtle">·</span>
                <span className="tabular-nums">{t("{m}m left", { m: remainingMin })}</span>
              </>
            )}
          </div>
          {description && (
            <p className="truncate text-label text-ink-muted">{description}</p>
          )}
          {progress != null && (
            <div className="mt-1.5 h-1 w-full max-w-[320px] overflow-hidden rounded-full bg-ink/15">
              <div
                className="h-full rounded-full bg-danger"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          )}
        </>
      ) : description ? (
        <p className="truncate text-label text-ink-muted">{description}</p>
      ) : (
        <p className="text-label text-ink-muted">{t("No program info available")}</p>
      )}
    </div>
  );
}
