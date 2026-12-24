import { Kashida } from "@/components/kashida";

/**
 * The name of the program beside the boat, the same in every layout. Drawn out
 * after its first letter, long and low like the hull; in a font without long
 * letters the word stands as it is. Outside the interface (window, taskbar,
 * installer) the name stays "Harbor".
 */
export function WordMark({ className = "" }: { className?: string }) {
  return (
    <span data-no-translate className={`whitespace-nowrap font-bold leading-none ${className}`}>
      <Kashida place={1}>هاربور</Kashida>
    </span>
  );
}
