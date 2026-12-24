import { ArrowLeftRight, Info } from "lucide-react";
import type { MatchEvent } from "@/lib/sports/espn";

export function BallIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.6l4.2 3-1.6 4.9H9.4l-1.6-4.9z" fill="currentColor" />
      <path d="M12 7.6V2.7M16.2 10.6l4.8-1.7M14.6 15.5l3 4M9.4 15.5l-3 4M7.8 10.6L3 8.9" />
    </svg>
  );
}

/** The referee's card, in its own colour in every theme. */
export function CardMark({ type }: { type: "yellow_card" | "red_card" }) {
  return (
    <span
      className={`inline-block h-[18px] w-[13px] shrink-0 rounded-[3px] ring-1 ring-black/20 ${type === "red_card" ? "bg-red-500" : "bg-yellow-400"}`}
    />
  );
}

export function EventMark({ type }: { type: MatchEvent["type"] }) {
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
        type === "goal" ? "bg-ink text-canvas" : "bg-raised text-ink-muted"
      }`}
    >
      {type === "goal" ? (
        <BallIcon size={22} />
      ) : type === "yellow_card" || type === "red_card" ? (
        <CardMark type={type} />
      ) : type === "substitution" ? (
        <ArrowLeftRight size={18} />
      ) : (
        <Info size={18} />
      )}
    </span>
  );
}
