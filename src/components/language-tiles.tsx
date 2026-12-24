import { useEffect, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { tmdbDiscover } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { ColorTile } from "./color-tile";
import { Row } from "./row";

type Lang = { iso: string; name: string; endonym: string; hue: number };

const LANGS: Lang[] = [
  { iso: "ko", name: "Korean", endonym: "한국어", hue: 25 },
  { iso: "ja", name: "Japanese", endonym: "日本語", hue: 350 },
  { iso: "es", name: "Spanish", endonym: "Español", hue: 60 },
  { iso: "fr", name: "French", endonym: "Français", hue: 260 },
  { iso: "zh", name: "Chinese", endonym: "中文", hue: 10 },
  { iso: "hi", name: "Hindi", endonym: "हिन्दी", hue: 300 },
  { iso: "de", name: "German", endonym: "Deutsch", hue: 40 },
  { iso: "it", name: "Italian", endonym: "Italiano", hue: 145 },
  { iso: "pt", name: "Portuguese", endonym: "Português", hue: 130 },
  { iso: "tr", name: "Turkish", endonym: "Türkçe", hue: 200 },
  { iso: "sv", name: "Swedish", endonym: "Svenska", hue: 230 },
  { iso: "da", name: "Danish", endonym: "Dansk", hue: 0 },
  { iso: "no", name: "Norwegian", endonym: "Norsk", hue: 250 },
  { iso: "ru", name: "Russian", endonym: "Русский", hue: 340 },
  { iso: "pl", name: "Polish", endonym: "Polski", hue: 170 },
  { iso: "th", name: "Thai", endonym: "ไทย", hue: 320 },
  { iso: "nl", name: "Dutch", endonym: "Nederlands", hue: 80 },
  { iso: "ar", name: "Arabic", endonym: "العربية", hue: 165 },
];

export function LanguageTiles() {
  const t = useT();
  return (
    <Row title={t("Browse by Language")} min={210} shape="tile" alwaysActive>
      {LANGS.map((l) => (
        <LanguageTile key={l.iso} lang={l} />
      ))}
    </Row>
  );
}

function LanguageTile({ lang }: { lang: Lang }) {
  const { settings } = useSettings();
  const { openFilter } = useView();
  const t = useT();
  const [titles, setTitles] = useState<Meta[]>([]);

  useEffect(() => {
    let cancelled = false;
    tmdbDiscover(settings.tmdbKey, "tv", {
      with_original_language: lang.iso,
      sort_by: "popularity.desc",
      "vote_count.gte": "150",
    })
      .then((list) => {
        if (!cancelled) setTitles(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang.iso, settings.tmdbKey]);

  return (
    <ColorTile
      name={t(lang.name)}
      mark={lang.endonym}
      colors={{ from: `oklch(0.42 0.13 ${lang.hue})`, to: `oklch(0.17 0.07 ${lang.hue})`, ink: `oklch(0.96 0.02 ${lang.hue})` }}
      titles={titles}
      onClick={() => openFilter({ kind: "language", mediaType: "tv", name: lang.name, iso: lang.iso })}
    />
  );
}
