import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useSettings } from "@/lib/settings";
import { buildStremboxdConfig } from "./settings-helper";

type Value = {
  enabled: boolean;
  username: string;
  configSegment: string;
  selectedCatalogs: string[];
  hiddenCatalogs: string[];
  catalogOrder: string[];
  showRatingsOnPosters: boolean;
  listRefs: Array<{ id: string; name: string; owner?: string; filmCount?: number }>;
  isActive: boolean;
  toggleHidden: (catalogId: string) => void;
  moveCatalog: (catalogId: string, delta: -1 | 1) => void;
};

const Ctx = createContext<Value | null>(null);

/** Up to boost-17 a sign-in with the Letterboxd password was kept here. */
try {
  localStorage.removeItem("harbor.letterboxd.session.v1");
} catch {
  void 0;
}

export function LetterboxdProvider({ children }: { children: ReactNode }) {
  const { settings, update } = useSettings();
  const lb = settings.letterboxd;

  const toggleHidden = useCallback(
    (catalogId: string) => {
      const hidden = new Set(lb.hiddenCatalogs);
      if (hidden.has(catalogId)) hidden.delete(catalogId);
      else hidden.add(catalogId);
      update({ letterboxd: { ...lb, hiddenCatalogs: [...hidden] } });
    },
    [lb, update],
  );

  const moveCatalog = useCallback(
    (catalogId: string, delta: -1 | 1) => {
      const current = lb.catalogOrder.length > 0 ? lb.catalogOrder : lb.selectedCatalogs;
      const idx = current.indexOf(catalogId);
      if (idx === -1) return;
      const swapWith = idx + delta;
      if (swapWith < 0 || swapWith >= current.length) return;
      const next = [...current];
      [next[idx], next[swapWith]] = [next[swapWith]!, next[idx]!];
      update({ letterboxd: { ...lb, catalogOrder: next } });
    },
    [lb, update],
  );

  const isActive = lb.enabled && lb.username.trim().length > 0;

  // A sign-in left it behind: it only cared for the name.
  useEffect(() => {
    if (!isActive) return;
    const encodedConfig = buildStremboxdConfig(lb);
    if (lb.encodedConfig !== encodedConfig) update({ letterboxd: { ...lb, encodedConfig } });
  }, [isActive, lb, update]);

  const value = useMemo<Value>(
    () => ({
      enabled: lb.enabled,
      username: lb.username,
      configSegment: lb.encodedConfig,
      selectedCatalogs: lb.selectedCatalogs,
      hiddenCatalogs: lb.hiddenCatalogs,
      catalogOrder: lb.catalogOrder,
      showRatingsOnPosters: lb.showRatingsOnPosters,
      listRefs: lb.listRefs,
      isActive,
      toggleHidden,
      moveCatalog,
    }),
    [lb, isActive, toggleHidden, moveCatalog],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLetterboxd(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLetterboxd outside LetterboxdProvider");
  return v;
}
