import { createContext, useContext, type ReactNode } from "react";

const OnTop = createContext(true);

/** Whether the page this is part of is the one on the screen. The pages behind it are
 *  kept as they are, and nothing of theirs is repeated or prepared meanwhile. */
export const useOnTop = (): boolean => useContext(OnTop);

export function Layer({ top, children }: { top: boolean; children: ReactNode }) {
  return (
    <div className={top ? "contents" : "hidden"}>
      <OnTop value={top}>{children}</OnTop>
    </div>
  );
}
