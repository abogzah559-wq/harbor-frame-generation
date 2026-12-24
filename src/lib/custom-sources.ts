export type CatalogSource = {
  addonId: string;
  type: string;
  catalogId: string;
};

export type NativeSource = {
  title?: string;
  sortBy?: string;
  sortHow?: string;
  /** provider "jikan": MyAnimeList (Jikan v4) path and query */
  path?: string;
  params?: Record<string, string>;
  filters?: Record<string, any>;
  provider: string;
  mediaType: string;
  tmdbSourceType?: string;
  tmdbId?: string | number | null;
  traktListId?: string | number | null;
  /** provider "anilist": catalog filters */
  anilist?: import("@/lib/nuvio/anilist-source").AnilistParams;
  /** provider "mdblist": list id (needs the user's MDBList key) */
  listId?: string;
};

/** Where the logo is looked up when the folder has no `titleLogoUrl`. "none":
 *  nowhere, the name is written in its place. */
export type FolderLogo = (
  | { kind: "network" | "company"; id: number }
  | { kind: "company-search"; query: string }
  | { kind: "none" }
) & {
  /** the folder's own logo is too dark for a tile: drawn white */
  dark?: boolean;
};

export type SourceFolder = {
  id: string;
  title: string;
  coverImageUrl: string | null;
  /** a wide picture without writing, for as long as the cover cannot be had */
  spareCoverUrl?: string;
  focusGifUrl: string | null;
  coverEmoji?: string | null;
  tileShape: "LANDSCAPE" | "POSTER" | "SQUARE";
  heroBackdropUrl?: string | null;
  titleLogoUrl?: string | null;
  /** show the company / network logo (from TMDB) instead of a cover */
  logo?: FolderLogo;
  /** the cover has English text baked in on its left/bottom: crop to the picture and show the title */
  coverCrop?: boolean;
  /** "content": the tile's picture comes from the folder's own catalog (best-known title) */
  art?: string;
  /** where that title comes from when the folder's own list needs a key the user has not entered */
  artSource?: NativeSource;
  /** one short line under the title */
  subtitle?: string;
  hideTitle?: boolean;
  catalogSources?: CatalogSource[];
  sources?: NativeSource[];
  _coverMode?: "image" | "emoji" | string;
};

export type SourceRow = {
  id: string;
  title: string;
  backdropImageUrl?: string | null;
  pinToTop?: boolean;
  focusGlowEnabled?: boolean;
  viewMode?: string;
  showAllTab?: boolean;
  /** "logo": tiles are company / network logos */
  layout?: string;
  folders: SourceFolder[];
};

/** The folder with the pictures its owner chose: a new cover takes the place of
 *  whatever else the tile would draw. */
export function withOwnImages(folder: SourceFolder, cover: string, gif: string): SourceFolder {
  const own = { ...folder, coverImageUrl: cover || null, focusGifUrl: gif || null };
  if (cover === (folder.coverImageUrl ?? "")) return own;
  delete own.coverCrop;
  delete own.spareCoverUrl;
  if (cover) {
    delete own.art;
    delete own.logo;
  }
  return own;
}

/** The user's rows that are more than a copy of a built-in one: one with the same
 *  name can have other folders, or covers of his own. */
export function ownRows(rows: SourceRow[], builtIn: SourceRow[]): SourceRow[] {
  const shipped = new Map(builtIn.flatMap((r) => r.folders).map((f) => [f.id, f]));
  const isCopy = (f: SourceFolder) => {
    const same = shipped.get(f.id);
    return !!same && f.coverImageUrl === same.coverImageUrl && (f.focusGifUrl ?? null) === (same.focusGifUrl ?? null);
  };
  return rows.filter((r) => !r.folders.every(isCopy));
}

export function isValidSourceRow(data: any): data is SourceRow {
  if (!data || typeof data !== "object") return false;
  if (typeof data.id !== "string" || typeof data.title !== "string") return false;
  if (!Array.isArray(data.folders) || data.folders.length === 0) return false;

  for (const folder of data.folders) {
    if (!folder || typeof folder !== "object") return false;
    if (typeof folder.id !== "string" || typeof folder.title !== "string") return false;
    if (folder.tileShape !== "LANDSCAPE" && folder.tileShape !== "POSTER" && folder.tileShape !== "SQUARE") return false;

    const hasCatalogSources = Array.isArray(folder.catalogSources) && folder.catalogSources.length > 0;
    const hasNativeSources = Array.isArray(folder.sources) && folder.sources.length > 0;

    if (!hasCatalogSources && !hasNativeSources) return false;

    if (hasCatalogSources) {
      for (const source of folder.catalogSources!) {
        if (!source || typeof source !== "object") return false;
        if (typeof source.addonId !== "string" || typeof source.type !== "string" || typeof source.catalogId !== "string") {
          return false;
        }
      }
    }

    if (hasNativeSources) {
      for (const source of folder.sources!) {
        if (!source || typeof source !== "object") return false;
        if (typeof source.provider !== "string" || typeof source.mediaType !== "string") {
          return false;
        }
      }
    }
  }

  return true;
}

export function parseSourceRows(jsonString: string): SourceRow[] {
  try {
    const data = JSON.parse(jsonString);
    if (Array.isArray(data)) {
      return data.filter(isValidSourceRow);
    } else if (isValidSourceRow(data)) {
      return [data];
    }
    return [];
  } catch {
    return [];
  }
}
