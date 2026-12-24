import { FitText } from "@/components/fit-text";

/** A name that is not ours to translate. It reads in its own direction
 *  ("BBC News") and ends on its own side, but sits where the text around it begins. */
export function OwnText({ children, className }: { children: string; className?: string }) {
  return (
    <FitText data-no-translate className={className}>
      {children}
    </FitText>
  );
}
