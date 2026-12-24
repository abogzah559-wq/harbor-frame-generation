import { useEffect, useState } from "react";
import { fetchInstalledAddons, fetchManifestAt, filterEnabled } from "@/lib/addon-store";
import {
  torboxAddonFor,
  torrentioBareAddon,
  userAddons,
  withDebridKeys,
  type Addon,
} from "@/lib/addons";
import { applyOrderToItems, loadDisplayOrder } from "@/lib/addons-store/reorder";
import { useStoppedSlugs } from "@/lib/debrid/registry";
import type { DebridSlug } from "@/lib/debrid/types";
import type { useSettings } from "@/lib/settings";

type Settings = ReturnType<typeof useSettings>["settings"];

function hasAnyResources(a: Addon): boolean {
  return (a.manifest.resources ?? []).length > 0;
}

function declaresStream(a: Addon): boolean {
  return (a.manifest.resources ?? []).some((r) =>
    typeof r === "string" ? r === "stream" : r.name === "stream",
  );
}

async function resolveManifests(addons: Addon[]): Promise<Addon[]> {
  return Promise.all(
    addons.map(async (a) => {
      if (hasAnyResources(a)) return a;
      const manifest = await fetchManifestAt(a.transportUrl).catch(() => null);
      return manifest ? { ...a, manifest } : a;
    }),
  );
}

export function useAddons(authKey: string | null, settings: Settings): {
  addons: Addon[] | null;
  userHasStreamAddons: boolean;
} {
  const stopped = useStoppedSlugs();
  const [addons, setAddons] = useState<Addon[] | null>(null);
  const [userHasStreamAddons, setUserHasStreamAddons] = useState(false);
  useEffect(() => {
    let cancelled = false;
    // An addon that is given the key of an ended subscription returns nothing playable.
    const key = (slug: DebridSlug, saved: string) => (stopped.includes(slug) ? "" : saved);
    const debridKeys = {
      rdKey: key("rd", settings.rdKey),
      tbKey: key("tb", settings.tbKey),
      adKey: key("ad", settings.adKey),
      pmKey: key("pm", settings.pmKey),
      dlKey: key("dl", settings.dlKey),
    };
    const torbox = torboxAddonFor(debridKeys.tbKey);
    (async () => {
      const stremioAddons = filterEnabled(authKey ? await userAddons(authKey).catch(() => []) : []);
      const installed = filterEnabled(await fetchInstalledAddons().catch(() => []));
      if (cancelled) return;
      const merged: Addon[] = [];
      const idxByUrl = new Map<string, number>();
      for (const a of [...stremioAddons, ...installed]) {
        const existingIdx = idxByUrl.get(a.transportUrl);
        if (existingIdx === undefined) {
          idxByUrl.set(a.transportUrl, merged.length);
          merged.push(a);
          continue;
        }
        if (!hasAnyResources(merged[existingIdx]) && hasAnyResources(a)) {
          merged[existingIdx] = a;
        }
      }
      const resolved = await resolveManifests(merged);
      if (cancelled) return;
      merged.length = 0;
      merged.push(...resolved);
      const savedOrder = loadDisplayOrder();
      if (savedOrder.length > 0) {
        const ordered = applyOrderToItems(merged, savedOrder);
        merged.length = 0;
        merged.push(...ordered);
      }
      const userStreamCount = merged.filter(declaresStream).length;
      setUserHasStreamAddons(userStreamCount > 0);
      const list = withDebridKeys(merged, debridKeys);
      // Note: no Torrentio instance wired to the debrid key is added here.
      // Real-Debrid refuses many requests that come from Torrentio's servers
      // ("Access denied" video), so plain Torrentio is used instead and
      // Harbor plays its torrents through the user's own debrid key.
      // Without any Torrentio, many setups only have small regional torrent
      // addons (Peerflix: Spanish releases with a handful of peers) that stall.
      // Torrentio's well-seeded releases are always added as well.
      const anyTorrentio = list.some((a) => /torrentio\.strem\.fun/.test(a.transportUrl ?? ""));
      if (!anyTorrentio) list.push(torrentioBareAddon());
      const existingTorboxIdx = list.findIndex(
        (a) =>
          a.manifest.id === "app.torbox.stremio" ||
          a.transportUrl?.includes("stremio.torbox.app"),
      );
      console.info(
        `[picker] authKey=${authKey ? "yes" : "no"} tbKey=${settings.tbKey ? "set" : "EMPTY"} stremioAddons=${stremioAddons.length} installed=${installed.length} merged=${merged.length} userStreamCount=${userStreamCount} hasTorbox=${existingTorboxIdx >= 0} torboxAutoAddable=${!!torbox}`,
      );
      if (torbox) {
        if (existingTorboxIdx >= 0) {
          const existing = list[existingTorboxIdx];
          if (existing.transportUrl !== torbox.transportUrl) {
            console.info("[picker] the TorBox addon gets the saved key");
            list[existingTorboxIdx] = torbox;
          }
        } else {
          console.info("[picker] auto-adding TorBox addon");
          list.push(torbox);
        }
      }
      console.info(
        `[picker] final addon list (${list.length}): ${list.map((a) => a.manifest.name).join(", ")}`,
      );
      setAddons(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [authKey, settings.rdKey, settings.tbKey, settings.adKey, settings.pmKey, settings.dlKey, stopped]);

  return { addons, userHasStreamAddons };
}
