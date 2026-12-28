import { useRef, useState, type ReactNode } from "react";
import { useView } from "@/lib/view";
import { hasBackdrop } from "@/lib/anime-art";
import type { SourceFolder } from "@/lib/custom-sources";
import { useAuth } from "@/lib/auth";
import { leaveCollection, pointAtCollection } from "@/lib/collections-ahead";
import { buildFolderGrid } from "@/lib/nuvio/folder-grid";
import { useFolderBackdrop, useFolderLogo } from "@/lib/nuvio/logos";
import { Pencil } from "lucide-react";
import { createPortal } from "react-dom";
import { EditFolderImagesModal } from "./edit-folder-images-modal";
import { FitText } from "./fit-text";
import { TileCard, TileHoverPicture, TileName, TilePicture } from "./tile-card";
import { useT } from "@/lib/i18n";
import { usePicture } from "@/lib/image-cache/use-picture";
import { useSettings } from "@/lib/settings";
import { useElapsed } from "@/lib/use-elapsed";
import { useNear } from "@/lib/visibility";

export function SourceFolderCard({
  folder,
  editMode,
  sourceId,
  onEditFolderImages,
}: {
  folder: SourceFolder;
  editMode?: boolean;
  sourceId?: string;
  onEditFolderImages?: (sourceId: string, folderId: string, cover: string, gif: string) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { openGrid } = useView();
  const { authKey } = useAuth();
  const [hover, setHover] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorAddon, setErrorAddon] = useState<string | null>(null);
  const [missingTmdbKey, setMissingTmdbKey] = useState<false | "tmdb" | "mdblist">(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [noCover, setNoCover] = useState<string | null>(null);

  const keys = { tmdbKey: settings.tmdbKey, mdblistKey: settings.mdblistKey, authKey };
  const point = () => {
    setHover(true);
    pointAtCollection(folder, keys);
  };
  const leave = () => {
    setHover(false);
    leaveCollection();
  };
  const handleClick = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await buildFolderGrid(folder, keys);
      if ("error" in res) {
        if (res.error === "tmdb-key") setMissingTmdbKey("tmdb");
        else if (res.error === "mdblist-key") setMissingTmdbKey("mdblist");
        else if (res.error === "addon") setErrorAddon(res.addonId);
        return;
      }
      openGrid(res);
    } finally {
      setLoading(false);
    }
  };

  const isLogo = !!folder.logo;
  const isPoster = !isLogo && folder.tileShape === "POSTER";
  const crop = folder.coverCrop ? { transform: "scale(1.8)", transformOrigin: "100% 0%" } : undefined;
  /** the picture of the folder's best-known title is its cover */
  const fromContent = !isLogo && (folder.art === "content" || !folder.coverImageUrl);
  const showTitle = !isLogo && (fromContent || !folder.hideTitle);

  return (
    <>
      <TileCard
        shape={isPoster ? "tall" : "wide"}
        onClick={handleClick}
        onMouseEnter={point}
        onMouseLeave={leave}
        onFocus={point}
        onBlur={leave}
        disabled={loading}
        title={isLogo ? folder.title : undefined}
        aria-label={showTitle ? undefined : folder.title}
        faceClassName={isLogo ? "bg-gradient-to-br from-white/[0.07] to-white/[0.02]" : "bg-surface"}
      >
        {isLogo ? (
          <FolderLogoArt folder={folder} />
        ) : (
          <>
            {fromContent ? (
              <FolderContentArt folder={folder} />
            ) : (
              <TilePicture
                owner={folder.id}
                url={folder.coverImageUrl}
                style={crop}
                behind={<UntilCover folder={folder} failed={noCover === folder.coverImageUrl} />}
                onFail={() => setNoCover(folder.coverImageUrl)}
              />
            )}
            {folder.focusGifUrl && <TileHoverPicture url={folder.focusGifUrl} active={hover} style={crop} />}
            {showTitle && !fromContent && (
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            )}
          </>
        )}

        {showTitle && <TileTitle folder={folder} />}
        {loading && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/35">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          </span>
        )}

        {editMode && sourceId && onEditFolderImages && (
          <div
            className="absolute end-3 top-3 z-10"
            onClick={(e) => {
              e.stopPropagation();
              setIsEditModalOpen(true);
            }}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-accent">
              <Pencil className="h-4 w-4" />
            </div>
          </div>
        )}
      </TileCard>

      {errorAddon && (
        <Notice title={t("Addon not installed")} onClose={() => setErrorAddon(null)}>
          <p>
            {t("This section depends on the addon")} <strong className="text-ink" dir="ltr">{errorAddon}</strong>.
          </p>
          <p>{t("You must install this addon in your Stremio account first so Harbor can fetch its works.")}</p>
        </Notice>
      )}
      {missingTmdbKey && (
        <Notice title={missingTmdbKey === "mdblist" ? t("Missing MDBList key") : t("Missing TMDB Key")} onClose={() => setMissingTmdbKey(false)}>
          <p>{missingTmdbKey === "mdblist" ? t("This section comes from an MDBList list.") : t("This section relies on TMDB discovery features.")}</p>
          <p>
            {missingTmdbKey === "mdblist"
              ? t("Add your free MDBList key in Settings › Library & Metadata (there's a Get key button next to it).")
              : t("Please add your TMDB API key in the Library & Metadata settings to view this folder.")}
          </p>
        </Notice>
      )}

    {editMode && sourceId && onEditFolderImages && (
      <EditFolderImagesModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        initialCover={folder.coverImageUrl}
        initialGif={folder.focusGifUrl}
        onSave={(cover, gif) => {
          onEditFolderImages(sourceId, folder.id, cover, gif);
        }}
      />
    )}
    </>
  );
}

function TileTitle({ folder }: { folder: SourceFolder }) {
  return (
    <div className="harbor-tile-title absolute inset-x-5 bottom-4 flex flex-col text-start [text-shadow:0_2px_28px_rgba(0,0,0,0.85)]">
      <FitText as="h3" lines={2} className="font-display text-title font-bold leading-[1.35] text-white">
        {folder.title}
      </FitText>
      {folder.subtitle && <p className="mt-1.5 text-body font-medium leading-snug text-white/85">{folder.subtitle}</p>}
    </div>
  );
}

/** Why a folder cannot be opened, and what to do about it. */
function Notice({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  return createPortal(
    <div
      className="pointer-events-auto fixed inset-0 z-[120] flex items-center justify-center bg-black/72 px-4 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal aria-label={title} className="flex w-full max-w-[440px] flex-col gap-4 rounded-2xl border border-edge-soft bg-elevated p-8 text-start shadow-[0_30px_80px_-25px_rgba(0,0,0,0.85)] animate-in zoom-in-95 fade-in duration-200">
        <h2 className="text-title font-bold text-ink">{title}</h2>
        <div className="flex flex-col gap-3 text-field text-ink-muted">{children}</div>
        <button type="button" onClick={onClose} className="btn btn-primary mt-2">
          {t("OK")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** What the folder opens, for the picture of its best-known title. */
function useFolderTitles(folder: SourceFolder) {
  const { settings } = useSettings();
  const { authKey } = useAuth();
  return async () => {
    const keys = { tmdbKey: settings.tmdbKey, mdblistKey: settings.mdblistKey, authKey };
    let res = await buildFolderGrid(folder, keys);
    if ("error" in res && folder.artSource) res = await buildFolderGrid({ ...folder, sources: [folder.artSource] }, keys);
    if ("error" in res) throw new Error(res.error);
    const tabs = res.tabs ?? [{ title: res.title, fetcher: res.fetcher }];
    const popular = tabs.find((x) => /رائج|مشهور|شعبي|popular|trend/i.test(x.title)) ?? tabs[0];
    const list = await popular.fetcher(1);
    if (list.some(hasBackdrop)) return list;
    // lists that only carry ids (MDBList): look the first few titles up
    const { meta: fetchMeta, narrowMediaType } = await import("@/lib/cinemeta");
    const full = await Promise.all(list.slice(0, 6).map((m) => fetchMeta(narrowMediaType(m.type), m.id).catch(() => null)));
    return full.filter((m): m is NonNullable<typeof m> => !!m);
  };
}

/** A company / network logo in its own colours over a dimmed wide picture: the
 *  folder's own, or else that of its best-known title. */
function FolderLogoArt({ folder }: { folder: SourceFolder }) {
  const { settings } = useSettings();
  const ref = useRef<HTMLSpanElement>(null);
  const near = useNear(ref);
  const entry = useFolderLogo(settings.tmdbKey, folder, ref, near);
  const { shown: logo, onBroken: onBrokenLogo } = usePicture([entry?.url], { owner: `${folder.id}|logo`, el: ref });
  const own = folder.heroBackdropUrl;
  const { url: found } = useFolderBackdrop(`bg:${folder.id}`, useFolderTitles(folder), ref, near && !own);
  const bg = own ?? found;
  return (
    <span ref={ref} className="absolute inset-0">
      {bg && (
        <TilePicture owner={folder.id} url={bg} className="brightness-[0.38] saturate-[0.85]" />
      )}
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/25" />
      {logo ? (
        <span className="absolute inset-0 flex items-center justify-center p-[16%]">
          <img
            src={logo.src}
            alt={folder.title}
            draggable={false}
            decoding="sync"
            onError={onBrokenLogo}
            className="max-h-full max-w-full object-contain drop-shadow-[0_4px_16px_rgba(0,0,0,0.7)]"
            style={entry?.dark ? { filter: "brightness(0) invert(1) drop-shadow(0 4px 16px rgba(0,0,0,0.7))" } : undefined}
          />
        </span>
      ) : (
        <TileName>{folder.title}</TileName>
      )}
    </span>
  );
}

/** A picture from the folder's own catalog (its best-known title), so the
 *  tile has no baked-in text and the title is written over it. */
function FolderContentArt({ folder }: { folder: SourceFolder }) {
  const ref = useRef<HTMLSpanElement>(null);
  const near = useNear(ref);
  const { url, failed } = useFolderBackdrop(`art:${folder.id}`, useFolderTitles(folder), ref, near);
  // Until the list answers, the pictures the folder came with are better than
  // none; not a cover that has the name drawn in.
  const spare = failed ? [folder.heroBackdropUrl, folder.hideTitle ? null : folder.coverImageUrl] : [];
  return (
    <span ref={ref} className="absolute inset-0">
      <UnderTitle folder={folder} url={url} spare={spare} />
    </span>
  );
}

/** A cover that takes longer than this is stood in for. */
const COVER_WAIT_MS = 6000;

/** What a tile shows until its cover is drawn, and then no more: after a while
 *  another picture. A name that is drawn into the cover is written here. */
function UntilCover({ folder, failed }: { folder: SourceFolder; failed: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const near = useNear(ref);
  const late = useElapsed(near, COVER_WAIT_MS);
  return (
    <span ref={ref} className="absolute inset-0">
      {failed || late ? (
        <>
          {folder.spareCoverUrl ? <UnderTitle folder={folder} url={folder.spareCoverUrl} /> : <FolderContentArt folder={folder} />}
          {folder.hideTitle && <TileTitle folder={folder} />}
        </>
      ) : (
        folder.hideTitle && <TileName>{folder.title}</TileName>
      )}
    </span>
  );
}

function UnderTitle({ folder, url, spare }: { folder: SourceFolder; url: string | null; spare?: Array<string | null | undefined> }) {
  return (
    <span className="absolute inset-0 bg-gradient-to-br from-white/[0.06] to-transparent">
      <TilePicture owner={folder.id} url={url} spare={spare} />
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
      <span aria-hidden className="absolute inset-0 bg-gradient-to-l from-black/35 via-transparent to-transparent rtl:bg-gradient-to-r" />
    </span>
  );
}
