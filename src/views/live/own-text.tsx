/** A name that is not ours to translate. It reads in its own direction
 *  ("BBC News") and is cut at its own end, but sits where the text around it begins. */
export function OwnText({ children, className = "", block = "" }: { children: string; className?: string; block?: string }) {
  return (
    <span data-no-translate className={`flex min-w-0 ${block}`}>
      <span dir="auto" className={`min-w-0 truncate ${className}`}>
        {children}
      </span>
    </span>
  );
}
