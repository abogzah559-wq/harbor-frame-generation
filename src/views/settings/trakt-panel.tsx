import { Check, ExternalLink, Link2, LogOut, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { TraktDeviceModal } from "@/components/trakt/trakt-device-modal";
import { useProfiles } from "@/lib/profiles";
import { avatarFrom } from "@/lib/avatar-source";
import { useSettings } from "@/lib/settings";
import { fetchTraktAvatar } from "@/lib/trakt/profile";
import { useTrakt } from "@/lib/trakt/provider";
import { openUrl } from "@/lib/window";
import { useT, timeAgo } from "@/lib/i18n";
import { Section, ToggleRow } from "./shared";
import { WatchlistSync } from "./trakt-panel/watchlist-sync";

export function TraktPanel() {
  const t = useT();
  const { isConnected, username, disconnect, session } = useTrakt();
  const { settings, update } = useSettings();
  const { activeProfile, updateProfile } = useProfiles();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [traktAvatar, setTraktAvatar] = useState<string | null>(null);

  useEffect(() => {
    if (!isConnected) {
      setTraktAvatar(null);
      return;
    }
    let live = true;
    fetchTraktAvatar().then((url) => {
      if (live) setTraktAvatar(url);
    });
    return () => {
      live = false;
    };
  }, [isConnected]);

  const pushAvatar = (url: string | null) => {
    update({ harborAvatar: url });
    if (activeProfile) updateProfile(activeProfile.id, { avatar: url });
  };

  useEffect(() => {
    if (settings.useTraktAvatar && traktAvatar && settings.harborAvatar !== traktAvatar) {
      pushAvatar(traktAvatar);
    }
  }, [settings.useTraktAvatar, traktAvatar]);

  const toggleTraktAvatar = (on: boolean) => {
    if (on) {
      if (traktAvatar) pushAvatar(traktAvatar);
      update(avatarFrom("trakt"));
    } else {
      update({ useTraktAvatar: false });
      if (settings.harborAvatar === traktAvatar) pushAvatar(null);
    }
  };

  return (
    <>
      {!isConnected ? (
        <section className="flex flex-col gap-5 rounded-xl bg-surface p-5">
          <div className="flex flex-col gap-2">
            <h2 className="text-heading font-medium text-ink">
              {t("Connect your Trakt account")}
            </h2>
            <p className="text-body text-ink-muted">
              {t("Track everything you watch, see your watchlist, and get personalized recommendations on Harbor's home page. Free at trakt.tv.")}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setModalOpen(true)}
              className="btn btn-primary"
            >
              <Link2 size={15} strokeWidth={2.2} />
              {t("Connect Trakt")}
            </button>
            <button
              onClick={() => openUrl("https://trakt.tv")}
              className="btn"
            >
              {t("About Trakt")}
              <ExternalLink size={13} strokeWidth={2.2} />
            </button>
          </div>
        </section>
      ) : (
        <Section
          title={t("Connected")}
          subtitle={t("Harbor will scrobble your playback to Trakt and sync your watchlist.")}
        >
          <div className="flex items-center justify-between gap-4 rounded-xl bg-surface px-5 py-3">
            <div className="flex items-center gap-3">
              {traktAvatar ? (
                <img
                  src={traktAvatar}
                  alt=""
                  draggable={false}
                  className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-edge"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/12 ring-1 ring-emerald-400/30 text-emerald-300">
                  <Check size={16} strokeWidth={2.4} />
                </span>
              )}
              <div className="flex flex-col gap-0.5">
                <span className="text-label font-medium text-ink">
                  {username ? <bdi>@{username}</bdi> : t("Connected")}
                </span>
                <span className="text-body text-ink-muted">
                  {t("Authorized {when}", { when: timeAgo((session?.createdAt ?? 0) * 1000) })}
                </span>
              </div>
            </div>
            {username && (
              <button
                onClick={() =>
                  openUrl(`https://trakt.tv/users/${encodeURIComponent(username)}`)
                }
                className="btn btn-sm"
              >
                {t("Open profile")}
                <ExternalLink size={11} strokeWidth={2.2} />
              </button>
            )}
          </div>
          {traktAvatar && (
            <ToggleRow
              label={t("Use my Trakt avatar as my Harbor avatar")}
              sub={t("Wear your Trakt profile picture across Harbor instead of the default.")}
              value={settings.useTraktAvatar}
              onChange={toggleTraktAvatar}
              leading={
                <img
                  src={traktAvatar}
                  alt=""
                  draggable={false}
                  className="h-9 w-9 rounded-full object-cover"
                />
              }
            />
          )}
          <ToggleRow
            label={t("Save where I stopped")}
            sub={t("Sends your place to Trakt and Simkl when you pause or leave, so another app can go on from there.")}
            value={settings.pauseListStatusOnPause}
            onChange={(v) => update({ pauseListStatusOnPause: v })}
          />
          {!confirmDisconnect ? (
            <button
              onClick={() => setConfirmDisconnect(true)}
              className="btn btn-sm btn-quiet self-start hover:text-red-300"
            >
              <Trash2 size={12} />
              {t("Disconnect from Trakt")}
            </button>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-400/5 p-3">
              <span className="text-body text-red-200">
                {t("Disconnect Trakt? Scrobbles and syncs will stop until you reconnect.")}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setConfirmDisconnect(false)}
                  className="btn btn-sm btn-quiet"
                >
                  {t("Cancel")}
                </button>
                <button
                  onClick={() => {
                    if (settings.useTraktAvatar && settings.harborAvatar === traktAvatar) {
                      pushAvatar(null);
                    }
                    update({ useTraktAvatar: false });
                    disconnect();
                    setConfirmDisconnect(false);
                  }}
                  className="flex items-center gap-1.5 rounded-md bg-red-400/20 px-3 py-1 text-body font-semibold text-red-200 hover:bg-red-400/30 min-h-10"
                >
                  <LogOut size={11} strokeWidth={2.4} />
                  {t("Disconnect")}
                </button>
              </div>
            </div>
          )}
        </Section>
      )}

      {isConnected && (
        <Section
          title={t("Move your watchlist")}
          subtitle={t("Copy your Harbor watchlist over to Trakt, or pull your Trakt watchlist into Harbor. Safe to run again, Trakt skips anything it already has.")}
        >
          <WatchlistSync />
        </Section>
      )}

      <Section
        title={t("Comments")}
        subtitle={t("Community comments from Trakt that appear on movie and show pages.")}
      >
        <ToggleRow
          label={t("Show comments on detail pages")}
          sub={t("Turn on to show the Trakt comments section on movies, shows, and episodes.")}
          value={settings.showTraktComments === true}
          onChange={(on) => update({ showTraktComments: on })}
        />
        <ToggleRow
          label={t("Blur comments by default")}
          sub={t("Comments and Letterboxd reviews are blurred until you reveal them, even if they are not tagged as spoilers.")}
          value={!!settings.blurComments}
          onChange={(on) => update({ blurComments: on })}
        />
      </Section>

      {modalOpen && <TraktDeviceModal onClose={() => setModalOpen(false)} />}
    </>
  );
}
