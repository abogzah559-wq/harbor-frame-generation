/** The name as the logo writes it, with its leaning o. Sized by the text around it. */
export function HarborWordmark({ className = "" }: { className?: string }) {
  return (
    <span
      data-no-translate
      className={`whitespace-nowrap font-medium leading-none tracking-tight ${className}`}
      style={{ fontFamily: '"Fraunces", "Iowan Old Style", "Georgia", serif', transform: "translateY(0.06em)" }}
    >
      Harb
      <span className="inline-block" style={{ transform: "rotate(7deg)", transformOrigin: "50% 65%" }}>
        o
      </span>
      r
    </span>
  );
}
