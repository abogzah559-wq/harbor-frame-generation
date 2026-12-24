import { useState } from "react";
import { useT } from "@/lib/i18n";
import { bodySize } from "@/lib/sports/arabic";
import type { MMAFighterProfile, SportsMatchDetail } from "@/lib/sports/espn";
import { PictureImg } from "@/components/picture";

/** The two fighters, and between them how they measure up. */
export function FightersTab({ detail, home, away }: { detail: SportsMatchDetail; home: MMAFighterProfile; away: MMAFighterProfile }) {
  const t = useT();
  const rows = [
    ["Height", bodySize(home.height), bodySize(away.height)],
    ["Weight", bodySize(home.weight), bodySize(away.weight)],
    ["Age", home.age, away.age],
    ["Reach", bodySize(home.reach), bodySize(away.reach)],
    ["Stance", t(home.stance), t(away.stance)],
  ];
  return (
    <div className="grid grid-cols-2 items-center gap-6 rounded-xl border border-edge-soft bg-surface p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] lg:p-8">
      <Fighter name={detail.home.name} image={home.fullImage} />
      <dl className="order-last col-span-2 flex flex-col divide-y divide-edge-soft lg:order-none lg:col-span-1">
        {rows.map(([label, h, a]) => (
          <div key={label} className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-4 py-4">
            <dd className="text-heading font-bold text-ink">{h || "–"}</dd>
            <dt className="text-label text-ink-muted">{t(label)}</dt>
            <dd className="text-end text-heading font-bold text-ink">{a || "–"}</dd>
          </div>
        ))}
      </dl>
      <Fighter name={detail.away.name} image={away.fullImage} />
    </div>
  );
}

function Fighter({ name, image }: { name: string; image: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className="flex min-w-0 flex-col items-center gap-4">
      <div className="flex h-72 w-full items-end justify-center lg:h-[clamp(240px,34vh,440px)]">
        {image && !failed && <PictureImg src={image} alt={name} onFail={() => setFailed(true)} className="h-full w-full object-contain object-bottom" />}
      </div>
      <figcaption data-no-translate className="text-title font-bold text-ink">{name}</figcaption>
    </figure>
  );
}
