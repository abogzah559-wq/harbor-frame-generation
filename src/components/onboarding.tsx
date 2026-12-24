import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { WindowControls } from "@/chrome/window-controls";
import { HarborMark } from "@/components/icons/harbor-mark";
import { WordMark } from "@/components/word-mark";
import { DoneStep } from "@/components/onboarding/done-step";
import { Dots } from "@/components/onboarding/dots";
import { LayoutStep } from "@/components/onboarding/layout-step";
import { SplashStep } from "@/components/onboarding/splash-step";
import { StreamingStep } from "@/components/onboarding/streaming-step";
import { StremioStep } from "@/components/onboarding/stremio-step";
import { SubtitlesStep } from "@/components/onboarding/subtitles-step";
import { TmdbStep } from "@/components/onboarding/tmdb-step";
import { WelcomeStep } from "@/components/onboarding/welcome-step";
import { useT } from "@/lib/i18n";
import { useOnboarding } from "@/lib/onboarding";
import { useView } from "@/lib/view";

type StepId = "splash" | "welcome" | "layout" | "tmdb" | "stremio" | "streaming" | "subtitles" | "done";
const STEPS: StepId[] = ["splash", "welcome", "layout", "tmdb", "stremio", "streaming", "subtitles", "done"];

export function OnboardingModal() {
  const { onboarded, finishOnboarding } = useOnboarding();
  // Harbor may be opened for the first time by a video: that comes first.
  const playing = useView().topKind === "player";
  const t = useT();
  const [stepIdx, setStepIdx] = useState(0);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!onboarded && !playing) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [onboarded, playing]);

  if (onboarded || playing) return null;

  const step = STEPS[stepIdx];
  const isSplash = step === "splash";
  const next = () => setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
  const back = () => setStepIdx((i) => Math.max(i - 1, 0));
  const finish = () => {
    setClosing(true);
    setTimeout(finishOnboarding, 320);
  };

  const optional = step === "tmdb" || step === "stremio" || step === "streaming" || step === "subtitles";

  return (
    <div
      data-tauri-drag-region
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-[125] flex flex-col bg-canvas ${
        closing ? "opacity-0 transition-opacity duration-300" : "animate-fade-in"
      }`}
    >
      {isSplash && <SplashStep onAdvance={next} />}
      <header data-tauri-drag-region className="absolute inset-x-0 top-0 z-10 flex h-20 items-center justify-between gap-4 px-gutter">
        <span className="flex items-center gap-2.5 text-ink">
          {!isSplash && step !== "welcome" && (
            <>
              <HarborMark className="h-8 w-8" />
              <WordMark className="text-display" />
            </>
          )}
        </span>
        <span className="flex items-center gap-4">
          {!isSplash && step !== "done" && (
            <button onClick={finish} className="btn btn-sm btn-quiet">
              {t("Skip setup")}
            </button>
          )}
          <WindowControls bare />
        </span>
      </header>

      {!isSplash && (
        <>
          <main data-tauri-drag-region className="harbor-list-fade flex min-h-0 flex-1 flex-col overflow-y-auto px-gutter pb-10 pt-24">
            <div key={step} className="animate-step-in m-auto w-full max-w-[clamp(720px,52vw,1100px)]">
              {step === "welcome" && <WelcomeStep />}
              {step === "layout" && <LayoutStep />}
              {step === "tmdb" && <TmdbStep />}
              {step === "stremio" && <StremioStep />}
              {step === "streaming" && <StreamingStep />}
              {step === "subtitles" && <SubtitlesStep />}
              {step === "done" && <DoneStep />}
            </div>
          </main>

          <footer className="shrink-0 border-t border-edge-soft px-gutter">
            <div className="mx-auto flex h-24 w-full max-w-[clamp(720px,52vw,1100px)] items-center justify-between gap-6">
              <Dots count={STEPS.length - 1} active={stepIdx - 1} onJump={(i) => setStepIdx(i + 1)} />
              <div className="flex items-center gap-3">
                {stepIdx > 1 && stepIdx < STEPS.length - 1 && (
                  <button onClick={back} className="btn btn-quiet">
                    {t("Back")}
                  </button>
                )}
                {optional && (
                  <button key={`skip-${step}`} onClick={next} className="btn btn-quiet animate-skip-in">
                    {t("Skip for now")}
                  </button>
                )}
                <button onClick={stepIdx < STEPS.length - 1 ? next : finish} className="btn btn-lg btn-primary">
                  {step === "welcome" ? t("Get Started") : step === "done" ? t("Enter Harbor") : t("Continue")}
                  <ArrowRight size={18} className="dir-icon" />
                </button>
              </div>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
