import { useEffect, useRef, useState } from "react";
import { Kashida } from "@/components/kashida";

function LogoLayer({
  url,
  title,
  onReady,
  onFailed,
}: {
  url: string;
  title: string;
  onReady: () => void;
  onFailed: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const done = () => {
    setLoaded(true);
    onReady();
  };
  return (
    <img
      src={url}
      alt={title}
      decoding="async"
      ref={(el) => {
        if (el?.complete && el.naturalWidth > 0) done();
      }}
      onLoad={done}
      onError={onFailed}
      className={`absolute bottom-0 start-0 max-h-[clamp(110px,10vw,190px)] w-auto max-w-[min(560px,46vw)] object-contain object-left rtl:object-right drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)] transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
    />
  );
}

export function TitlePlate({ title, logo, loading }: { title: string; logo?: string; loading: boolean }) {
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const active = logo && !failed.has(logo) ? logo : undefined;
  const [layers, setLayers] = useState<{ id: number; url: string }[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    if (!active) {
      setLayers((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    setLayers((prev) =>
      prev[prev.length - 1]?.url === active ? prev : [...prev, { id: nextId.current++, url: active }],
    );
  }, [active]);

  const settle = (id: number) =>
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      return idx > 0 ? prev.slice(idx) : prev;
    });

  const hasLogo = layers.length > 0;

  if (loading && !hasLogo) return <div className="min-h-[clamp(58px,6.5vw,135px)]" />;

  return (
    <div className="relative flex min-h-[clamp(58px,6.5vw,135px)] flex-col justify-end">
      <h1 data-no-translate
        className={`font-display text-[clamp(44px,5vw,104px)] font-bold leading-[1.45] text-ink title-room line-clamp-2 transition-opacity duration-500 ${hasLogo ? "opacity-0" : "opacity-100"}`}
      >
        <Kashida>{title}</Kashida>
      </h1>
      {layers.map((l) => (
        <LogoLayer
          key={l.id}
          url={l.url}
          title={title}
          onReady={() => settle(l.id)}
          onFailed={() => {
            setFailed((s) => new Set(s).add(l.url));
            setLayers((prev) => prev.filter((x) => x.id !== l.id));
          }}
        />
      ))}
    </div>
  );
}
