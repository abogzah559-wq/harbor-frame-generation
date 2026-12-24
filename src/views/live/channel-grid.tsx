import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, SearchX } from "lucide-react";
import { NoAnswer } from "@/components/no-answer";
import type { Meta } from "@/lib/cinemeta";
import { useT, formatNumber } from "@/lib/i18n";
import { isHydratableChannel } from "@/lib/iptv/channel-hydration";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import type { EpgIndex, IptvChannel } from "@/lib/iptv/types";
import { findCurrent } from "@/lib/iptv/xmltv";
import { ChannelCard } from "./channel-card";
import { useChannelHydration } from "./hooks/use-channel-hydration";
import { useLazyVisible } from "./hooks/use-lazy-visible";

export function ChannelGrid({
  channels,
  onPlay,
  onInfo,
  epg,
  nowMs,
  resetKey,
}: {
  channels: IptvChannel[];
  onPlay: (ch: IptvChannel) => void;
  onInfo?: (meta: Meta) => void;
  epg: EpgIndex | null;
  nowMs: number;
  resetKey: string;
}) {
  const t = useT();
  const { visible, sentinelRef, hasMore } = useLazyVisible(channels, resetKey);
  const visibleNames = useMemo(
    () => visible.filter(isHydratableChannel).map((c) => c.name),
    [visible],
  );
  const hydrations = useChannelHydration(visibleNames);
  const tvgIdCounts = useMemo(() => computeTvgIdCounts(channels), [channels]);
  const hasGuide = !!epg && epg.byChannel.size > 0;
  const nowMinute = Math.floor(nowMs / 60_000);
  const nowByChannel = useMemo(() => {
    const m = new Map<string, { current: ReturnType<typeof findCurrent>["current"]; next: ReturnType<typeof findCurrent>["next"] }>();
    for (const ch of visible) {
      const programs = epgProgramsForChannel(ch, epg, tvgIdCounts);
      m.set(ch.id, findCurrent(programs, nowMs));
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, epg, tvgIdCounts, nowMinute]);
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(clamp(212px,12vw,280px),1fr))] gap-4">
        {visible.map((ch) => {
          const { current, next } = nowByChannel.get(ch.id) ?? { current: null, next: null };
          const hydrated = hydrations.get(ch.name) ?? null;
          return (
            <ChannelCard
              key={ch.id}
              channel={ch}
              onPlay={onPlay}
              onInfo={onInfo}
              current={current}
              next={next}
              now={nowMs}
              hydrated={hydrated}
              inGuide={hasGuide}
            />
          );
        })}
      </div>
      {hasMore ? (
        <div ref={sentinelRef} className="flex h-16 items-center justify-center">
          <div className="flex items-center gap-2 text-body text-ink-subtle">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-subtle" />
            {t("Loading more channels ({shown} of {total})", {
              shown: formatNumber(visible.length),
              total: formatNumber(channels.length),
            })}
          </div>
        </div>
      ) : channels.length > visible.length ? (
        <div className="mx-auto max-w-[520px] text-center text-body text-ink-subtle">
          {t("Showing first {shown} of {total} channels. Use search or a category to narrow down.", {
            shown: formatNumber(visible.length),
            total: formatNumber(channels.length),
          })}
        </div>
      ) : (
        channels.length > 60 && (
          <div className="mx-auto text-body text-ink-subtle">
            {t("All {total} channels loaded", { total: formatNumber(channels.length) })}
          </div>
        )
      )}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useT();
  const classified = useMemo(() => classifyError(message), [message]);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(classified.raw);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  return (
    <div className="mx-auto flex max-w-[640px] flex-col items-center gap-3 pb-10 text-center">
      <NoAnswer title={t(classified.title)} text={t(classified.hint)} onRetry={onRetry} className="min-h-0!">
        <button type="button" onClick={copy} className="btn">
          {copied ? <Check size={18} /> : <Copy size={18} />}
          {copied ? t("Copied") : t("Copy error")}
        </button>
      </NoAnswer>
      <p className="text-label leading-relaxed text-ink-subtle">
        {t(
          "Heads up: most IPTV providers cap how many streams an account can run at the same time. If other devices or players are using these credentials, close them and try again.",
        )}
      </p>
      <div className="w-full">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mx-auto flex items-center gap-1.5 text-caption font-semibold text-ink-subtle transition-colors hover:text-ink-muted"
        >
          {expanded ? <ChevronUp size={12} strokeWidth={2.2} /> : <ChevronDown size={12} strokeWidth={2.2} />}
          {t("Technical details")}
        </button>
        {expanded && (
          <pre dir="ltr" className="mt-2.5 max-h-[200px] text-start overflow-auto whitespace-pre-wrap break-words rounded-lg bg-canvas/70 p-3 font-mono text-caption leading-relaxed text-ink-subtle">
            {classified.raw}
          </pre>
        )}
      </div>
    </div>
  );
}

function classifyError(raw: string): { title: string; hint: string; raw: string } {
  const lower = raw.toLowerCase();
  if (lower.includes("!doctype html") || lower.includes("<html")) {
    return {
      title: "Provider returned a webpage, not a playlist",
      hint: "Credentials are likely expired or the subscription is inactive. Edit the playlist URL above, or contact your provider.",
      raw,
    };
  }
  if (lower.includes("inactive") || lower.includes("expired") || lower.includes("banned") || lower.includes("disabled")) {
    return {
      title: "Account is not active",
      hint: "This Xtream account is expired, banned, or disabled on the provider side. Renew or confirm with your provider.",
      raw,
    };
  }
  if (lower.includes("auth failed") || lower.includes("rejected these credentials")) {
    return {
      title: "Xtream login was rejected",
      hint: "The server URL, username, or password is wrong. Edit the playlist and re-check the credentials your provider sent.",
      raw,
    };
  }
  if (lower.includes("non-json") || lower.includes("webpage instead")) {
    return {
      title: "Provider did not return valid data",
      hint: "The server replied with a webpage instead of Xtream data. The account may be expired, or the server URL is not an Xtream panel.",
      raw,
    };
  }
  if (lower.includes("401")) {
    return {
      title: "Bad username or password",
      hint: "The credentials in the URL are wrong. Edit the playlist and double check the username and password against what your provider sent.",
      raw,
    };
  }
  if (lower.includes("403")) {
    return {
      title: "Provider blocked the request",
      hint: "Your IP or device is blocked. Some providers geo restrict or limit how many devices can connect at once.",
      raw,
    };
  }
  if (lower.includes("404")) {
    return {
      title: "Playlist URL not found",
      hint: "The server responded but the playlist is not at that URL. Check for typos and verify with your provider.",
      raw,
    };
  }
  if (lower.includes("429")) {
    return {
      title: "Provider is rate limiting",
      hint: "Too many requests from your IP. Wait a minute and try again.",
      raw,
    };
  }
  if (lower.includes("503") || lower.includes("max-connections") || lower.includes("max connections")) {
    return {
      title: "Provider refused service",
      hint: "Most common cause: this account is at its max simultaneous connections. Close other devices and players using these credentials.",
      raw,
    };
  }
  if (lower.includes("did not respond") || lower.includes("gave up after") || lower.includes("timeout") || lower.includes("timed out")) {
    return {
      title: "Server did not respond",
      hint: "The playlist server is down or your network is blocking it. Try again in a few minutes.",
      raw,
    };
  }
  if (lower.includes("dns") || lower.includes("resolve") || lower.includes("name not resolved")) {
    return {
      title: "Could not resolve hostname",
      hint: "The URL hostname is wrong or no longer exists. Many providers rotate domains; ask your provider for an updated playlist URL.",
      raw,
    };
  }
  if (lower.includes("refused")) {
    return {
      title: "Connection refused",
      hint: "The playlist server actively refused the connection.",
      raw,
    };
  }
  if (lower.includes("reset")) {
    return {
      title: "Connection reset by server",
      hint: "The server rejected the request. Some providers block generic clients; verify the credentials work in their official app first.",
      raw,
    };
  }
  if (lower.includes("error sending request") || lower.includes("tcp connect") || lower.includes("unreachable")) {
    return {
      title: "Could not reach playlist server",
      hint: "The host did not respond. The URL may have expired (many providers rotate domains), the server is down, or your network is blocking it. Contact your provider for an updated URL.",
      raw,
    };
  }
  if (lower.includes("empty body") || lower.includes("empty response")) {
    return {
      title: "Server returned an empty response",
      hint: "The server is reachable but is not sending any data. Check the URL or contact your provider.",
      raw,
    };
  }
  if (lower.includes("no channels")) {
    return {
      title: "Playlist contained no channels",
      hint: "The URL is valid but the playlist is empty. The provider may be in maintenance, or the URL is misconfigured.",
      raw,
    };
  }
  if (lower.includes("too large")) {
    return {
      title: "Playlist is too large",
      hint: "Harbor caps playlists at 80 MB to stay responsive. Most providers offer a filtered URL with fewer channels.",
      raw,
    };
  }
  return {
    title: "Could not load this playlist",
    hint: raw,
    raw,
  };
}

export function EmptyResult({ onClear }: { onClear: () => void }) {
  const t = useT();
  return (
    <div className="empty-state h-full">
      <SearchX />
      <h2>{t("No channels match")}</h2>
      <p>{t("Try another word or another category.")}</p>
      <button onClick={onClear} className="btn btn-primary mt-2">
        {t("Show all channels")}
      </button>
    </div>
  );
}
