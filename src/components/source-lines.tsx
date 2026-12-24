import {
  Calendar,
  CloudDownload,
  Clock,
  Film,
  Globe,
  HardDrive,
  Languages,
  Link,
  Package,
  Search,
  Settings2,
  Tag,
  Users,
  Volume2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Fragment } from "react";

// Addons mark the facts of a source with small colour pictures. The same marks as line icons.
const ICONS: Array<[string, LucideIcon]> = [
  ["👤👥🌱🧑", Users],
  ["💾📀💿", HardDrive],
  ["📦🗃", Package],
  ["⚙🛠", Settings2],
  ["🔗", Link],
  ["🌐🌎🌍🌏", Globe],
  ["🗣💬", Languages],
  ["🔊🎧🎵🔉", Volume2],
  ["🎥🎬🎞📹📺", Film],
  ["🔎🔍", Search],
  ["🏷", Tag],
  ["📅🗓", Calendar],
  ["⏱🕒⌛⏳", Clock],
  ["⬇📥⏬☁", CloudDownload],
  ["⚡", Zap],
];

const ICON_OF = new Map(ICONS.flatMap(([marks, icon]) => [...marks].map((m) => [m, icon] as const)));
const MARK = new RegExp(`([${[...ICON_OF.keys()].join("")}])\\uFE0F?[ \\t]*`, "u");

/** The text of a source as its addon wrote it, with line icons in place of the colour ones. */
export function SourceLines({ text }: { text: string }) {
  return text.split(MARK).map((part, i) => {
    const Icon = i % 2 === 1 ? ICON_OF.get(part) : undefined;
    if (!Icon) return part ? <Fragment key={i}>{part}</Fragment> : null;
    return <Icon key={i} aria-hidden strokeWidth={2} className="mx-1 inline-block size-[1.05em] align-[-0.16em] text-ink-subtle" />;
  });
}
