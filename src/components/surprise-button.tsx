import { Dices } from "lucide-react";
import { useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { randomTitle } from "@/lib/random-title";
import { useView } from "@/lib/view";

/** Opens a title of these lists that was not watched yet. */
export function SurpriseButton({ lists, className = "" }: { lists: Array<(page: number) => Promise<Meta[]>>; className?: string }) {
  const t = useT();
  const { openMeta } = useView();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pick = async () => {
    if (asking) return;
    setAsking(true);
    const found = await randomTitle(lists).catch(() => null);
    setAsking(false);
    // The viewer may have gone on by themselves meanwhile.
    if (found && button.current?.checkVisibility()) openMeta(found);
  };
  return (
    <button ref={button} type="button" onClick={pick} aria-busy={asking} title={t("Opens a title from here that you have not watched")} className={`btn btn-lg btn-glass ${className}`}>
      <Dices size={20} className={asking ? "animate-spin" : ""} />
      {t("Surprise me")}
    </button>
  );
}
