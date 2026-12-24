import { useMemo } from "react";
import { useSettings } from "@/lib/settings";
import { createAllDebrid } from "./alldebrid";
import { createDebridLink } from "./debridlink";
import { createPremiumize } from "./premiumize";
import { createRealDebrid } from "./realdebrid";
import { createTorbox } from "./torbox";
import { plays, tagOf, useDebridStatuses, type DebridStatus } from "./status";
import type { DebridSlug, DebridStore } from "./types";

export type DebridKeys = {
  rdKey: string;
  tbKey: string;
  adKey: string;
  pmKey: string;
  dlKey: string;
};

export function buildDebridClients(keys: DebridKeys): DebridStore[] {
  const clients: DebridStore[] = [];
  if (keys.rdKey) clients.push(createRealDebrid(keys.rdKey));
  if (keys.tbKey) clients.push(createTorbox(keys.tbKey));
  if (keys.adKey) clients.push(createAllDebrid(keys.adKey));
  if (keys.pmKey) clients.push(createPremiumize(keys.pmKey));
  if (keys.dlKey) clients.push(createDebridLink(keys.dlKey));
  return clients;
}

export type SavedDebrid = { client: DebridStore; key: string };

/** Every service a key is saved for, also when its subscription ended. */
export function useSavedDebrids(): SavedDebrid[] {
  const { settings } = useSettings();
  return useMemo(
    () => {
      const { rdKey, tbKey, adKey, pmKey, dlKey } = settings;
      const keyOf = { rd: rdKey, tb: tbKey, ad: adKey, pm: pmKey, dl: dlKey } as Record<DebridSlug, string>;
      return buildDebridClients({ rdKey, tbKey, adKey, pmKey, dlKey }).map((client) => ({ client, key: keyOf[client.slug] }));
    },
    [settings.rdKey, settings.tbKey, settings.adKey, settings.pmKey, settings.dlKey],
  );
}

/** The services that can play: a subscription that ended or a key that is refused takes its servers along. */
export function useDebridClients(): DebridStore[] {
  const saved = useSavedDebrids();
  const statuses = useDebridStatuses();
  const out = saved.filter(({ client, key }) => plays(statusFor(statuses[client.slug], key)));
  const which = out.map(({ client }) => client.slug).join();
  // The answers are refreshed often; the list changes only when a service comes or goes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => out.map(({ client }) => client), [saved, which]);
}

export type StoppedDebrid = SavedDebrid & { status: DebridStatus };

/** Saved services that play nothing now, with the reason. */
export function useStoppedDebrids(): StoppedDebrid[] {
  const saved = useSavedDebrids();
  const statuses = useDebridStatuses();
  return useMemo(
    () =>
      saved.flatMap((d) => {
        const status = statusFor(statuses[d.client.slug], d.key);
        return status && !plays(status) ? [{ ...d, status }] : [];
      }),
    [saved, statuses],
  );
}

/** What addons offer through these services plays nothing. A key that is refused
 *  says that of Harbor's own only: an addon has a key of its own. */
export function useStoppedSlugs(): DebridSlug[] {
  const which = useStoppedDebrids().flatMap((d) => (d.status.state === "badKey" ? [] : d.client.slug)).join();
  return useMemo(() => (which ? (which.split(",") as DebridSlug[]) : []), [which]);
}

/** What is known about this very key; an answer for an older key says nothing. */
export function statusFor(status: DebridStatus | undefined, key: string): DebridStatus | undefined {
  return status?.keyTag === tagOf(key) ? status : undefined;
}
