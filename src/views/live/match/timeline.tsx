import { useState } from "react";
import { matchEventText } from "@/lib/sports/arabic";
import type { MatchEvent, SportsMatchDetail } from "@/lib/sports/espn";
import { EventMark } from "./event-mark";
import { eventPlayer, eventSide, type Side } from "./sides";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";

/** The match minute by minute: each team's events on its own side of the line. */
export function Timeline({ detail }: { detail: SportsMatchDetail }) {
  return (
    <ol className="relative flex flex-col justify-between gap-2 rounded-xl border border-edge-soft bg-surface px-4 py-6 lg:px-8 min-[144rem]:gap-6 min-[144rem]:py-8">
      <span aria-hidden className="absolute inset-y-6 start-1/2 -ms-px w-0.5 bg-edge-soft" />
      {detail.events.map((e, i) => {
        const side = eventSide(detail, e);
        return (
          <li key={e.id || i} className="relative grid grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)] items-center gap-4">
            {side ? (
              <>
                {side === "home" ? <Happened detail={detail} event={e} side="home" /> : <span />}
                <Minute text={e.time} />
                {side === "away" && <Happened detail={detail} event={e} side="away" />}
              </>
            ) : (
              <span className="col-span-3 mx-auto my-1 flex items-center gap-2 rounded-full border border-edge-soft bg-elevated px-4 py-1.5 text-label font-semibold text-ink-muted">
                {matchEventText(e)}
                {e.time && <bdi className="text-ink-subtle">{e.time}</bdi>}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Minute({ text }: { text: string }) {
  return (
    <span className="flex h-8 w-16 items-center justify-center rounded-full bg-raised text-label font-bold text-ink">
      <bdi>{text || "–"}</bdi>
    </span>
  );
}

function Happened({ detail, event, side }: { detail: SportsMatchDetail; event: MatchEvent; side: Side }) {
  const home = side === "home";
  const player = eventPlayer(home ? detail.homeRoster : detail.awayRoster, event);
  const name = event.participantName || player?.name;
  const goal = event.type === "goal";
  const [noPhoto, setNoPhoto] = useState(false);
  return (
    <div
      className={`flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-3 py-2 ${goal ? "bg-raised" : ""} ${
        home ? "flex-row-reverse justify-self-end text-end" : "justify-self-start text-start"
      }`}
    >
      <EventMark type={event.type} />
      {player?.image && !noPhoto && (
        <PictureImg
          src={player.image}
          onFail={() => setNoPhoto(true)}
          className="h-10 w-10 shrink-0 rounded-full bg-canvas object-cover"
        />
      )}
      <span className="flex min-w-0 flex-col">
        <FitText data-no-translate={name ? true : undefined} className={`text-ink ${goal ? "text-subtitle font-bold min-[144rem]:text-heading" : "text-field font-semibold min-[144rem]:text-subtitle"}`}>
          {name || matchEventText(event)}
        </FitText>
        {name && <span className="truncate text-body text-ink-muted min-[144rem]:text-field">{matchEventText(event)}</span>}
      </span>
    </div>
  );
}
