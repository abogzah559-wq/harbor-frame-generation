import { invoke } from "@tauri-apps/api/core";
import { isWindowsDesktop } from "@/lib/platform";
import { redact } from "@/lib/redact";

/** Mirrors tagged console lines ("[player] …", "[mpv] …", "[boost] …") into
 *  %LOCALAPPDATA%\app.harbor\boost\player-log.txt so playback issues can be
 *  diagnosed. The file stays on this PC and holds no links or tokens. */
let buf: string[] = [];
let timer: number | null = null;

const TAGS = /^\[(player|mpv|boost|resume|episode|selfupdate|ai-sub|audio)/;

function flush() {
  timer = null;
  if (!buf.length) return;
  const lines = buf;
  buf = [];
  invoke("boost_log", { lines }).catch(() => {});
}

/** Local date and time, as the user's own clock shows it. */
export function stamp(d = new Date()): string {
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
    `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
  );
}

export function diag(...parts: unknown[]) {
  const text = parts
    .map((p) => {
      if (typeof p === "string") return p;
      if (p instanceof Error) return `${p.name}: ${p.message}`;
      try {
        return JSON.stringify(p);
      } catch {
        return String(p);
      }
    })
    .join(" ");
  buf.push(`${stamp()} ${redact(text)}`.slice(0, 2000));
  if (timer == null) timer = window.setTimeout(flush, 800);
}

export function installDiagLog() {
  if (!isWindowsDesktop()) return;
  for (const level of ["log", "warn", "error"] as const) {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      orig(...args);
      const first = args[0];
      if (level === "error" || (typeof first === "string" && TAGS.test(first))) {
        diag(level.toUpperCase(), ...args);
      }
    };
  }
  diag("[diag] Harbor started");
}
