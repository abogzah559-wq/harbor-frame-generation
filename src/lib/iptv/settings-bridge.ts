import { storedSettings } from "@/lib/settings/load";
import type { XtreamContainer } from "./xtream";

export function liveContainerPref(): XtreamContainer {
  return storedSettings().iptvLiveContainer;
}

export function epgOffsetHoursPref(): number {
  return storedSettings().iptvEpgOffsetHours;
}
