import { useState } from "react";
import { LogIn } from "lucide-react";
import stremioWordmark from "@/assets/stremio-wordmark.png";
import { AuthModal } from "@/components/auth-modal";
import { ContinueCard } from "@/components/continue-card";
import { Kashida } from "@/components/kashida";
import { Row } from "@/components/row";
import { useT } from "@/lib/i18n";
import { type LibraryItem } from "@/lib/stremio";
import { isLibraryItemWatched } from "@/lib/trakt/library-key";

type Props = {
  signedIn: boolean;
  /** the library has not answered yet */
  loading: boolean;
  /** the library could not be reached and nothing is known from before */
  lost: boolean;
  items: LibraryItem[];
  watchedSet?: Set<string>;
  onDismiss: (item: LibraryItem) => void;
};

export function CWSection({ signedIn, loading, lost, items, watchedSet, onDismiss }: Props) {
  const t = useT();
  const [showAuth, setShowAuth] = useState(false);

  const signInButton = signedIn ? null : (
    <button
      type="button"
      onClick={() => setShowAuth(true)}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-edge-soft px-3 py-1 text-body font-medium text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
    >
      <LogIn size={13} strokeWidth={2.2} />
      {t("profile.signIn")}
    </button>
  );

  const authModal = showAuth ? <AuthModal onClose={() => setShowAuth(false)} /> : null;

  if (items.length > 0) {
    return (
      <>
        <Row
          title={t("Continue Watching")}
          min={260}
          shape="wide"
          scrollKey="home:cw"
          headerRight={signInButton}
        >
          {items.map((item) => (
            <ContinueCard
              key={item._id}
              item={item}
              watched={watchedSet ? isLibraryItemWatched(item, watchedSet) : false}
              onDismiss={onDismiss}
            />
          ))}
        </Row>
        {authModal}
      </>
    );
  }
  if (signedIn && loading) {
    return (
      <Row title={t("Continue Watching")} min={260} shape="wide" scrollKey="home:cw">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="harbor-loading aspect-[16/9] rounded-xl" aria-hidden />
        ))}
      </Row>
    );
  }
  if (signedIn && lost) return null;
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-title font-bold leading-[1.4] tracking-tight text-ink"><Kashida>{t("Continue Watching")}</Kashida></h3>
      <div className="empty-note">
        {signedIn ? (
          <p className="text-field leading-relaxed text-ink-muted">
            {t("Nothing in progress yet. Press Play on something.")}
          </p>
        ) : (
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-field leading-relaxed text-ink-muted">
            <span>{t("Sign in to")}</span>
            <button
              type="button"
              onClick={() => setShowAuth(true)}
              className="rounded-md transition-opacity hover:opacity-80"
              aria-label={t("profile.signIn")}
            >
              <img
                src={stremioWordmark}
                alt="Stremio"
                className="relative top-0.5 h-7 w-auto select-none grayscale invert"
                draggable={false}
              />
            </button>
            <span>{t("to bring in your library.")}</span>
          </p>
        )}
      </div>
      {authModal}
    </div>
  );
}
