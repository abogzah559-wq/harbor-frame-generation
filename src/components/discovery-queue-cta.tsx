import { ArrowRight } from "lucide-react";
import type { FeedItem } from "@/lib/feed";
import { useT } from "@/lib/i18n";
import { rpdbPoster } from "@/lib/providers/rpdb";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { Poster } from "./poster";

export function DiscoveryQueueCta({ items }: { items: FeedItem[] }) {
  const { settings } = useSettings();
  const { openQueue } = useView();
  const t = useT();
  const peek = items.slice(0, 6);

  if (peek.length === 0) return null;

  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex items-baseline justify-between">
        <h2 className="section-title">
          {t("Your Discovery Queue")}
        </h2>
        <span className="text-body text-ink-muted">
          {t("{count} picks ready", { count: items.length })}
        </span>
      </div>
      <button
        type="button"
        onClick={openQueue}
        className="group relative flex h-[180px] items-stretch overflow-hidden rounded-xl border border-edge-soft bg-elevated text-start"
      >
        <div className="absolute inset-0 grid grid-cols-6 gap-px">
          {peek.map((item, i) => (
            <div
              key={item.meta.id}
              className="relative overflow-hidden"
              style={{ opacity: 0.45 + i * 0.06 }}
            >
              <Poster
                src={item.meta.background ?? rpdbPoster(settings.rpdbKey, item.meta.id, item.meta.poster)}
                seed={item.meta.id}
                ratio="landscape"
                className="absolute inset-0 h-full rounded-none"
              />
            </div>
          ))}
        </div>
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, oklch(0.10 0.02 260 / 0.85) 0%, oklch(0.10 0.02 260 / 0.35) 50%, oklch(0.10 0.02 260 / 0.85) 100%)",
          }}
        />
        <div className="relative flex w-full items-center justify-center px-gutter">
          <span className="btn btn-lg btn-glass">
            {t("Explore your queue")}
            <ArrowRight size={20} className="dir-icon transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
          </span>
        </div>
      </button>
    </section>
  );
}
