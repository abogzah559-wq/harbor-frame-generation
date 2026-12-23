/**
 * Removes what a log must not hold: links (only the host stays), tokens and
 * keys, info hashes, file names, e-mail addresses and the Windows user name.
 * Applied to every line before it is written to a file.
 */

const MEDIA_FILE = /\.(mkv|mp4|m4v|avi|mov|ts|m2ts|webm|wmv|flv|srt|ass|ssa|vtt|sub|idx|zip|rar)$/i;
/** Longest line worth reading; keeps every rule below fast. */
const MAX = 4000;

const RULES: Array<[RegExp, string | ((...m: string[]) => string)]> = [
  [/\bmagnet:\?[^\s"'<>\]]+/gi, "magnet:…"],
  // scheme://user:pass@host:port/path?query → scheme://host/…
  [
    /\b([a-z][a-z0-9+.-]{1,15}):\/\/(?:[^\s"'<>\]/@]*@)?(\[[0-9a-f:]+\]|[^\s"'<>\]/:?#\\]+)(?::\d+)?([/?#][^\s"'<>\]]*)?/gi,
    (_all, scheme, host, rest) => `${scheme}://${host}${rest && rest !== "/" ? "/…" : ""}`,
  ],
  [/\b(authorization|cookie|x-api-key)(["']?\s*[:=]\s*["']?)[^"'\r\n,}]+/gi, "$1$2…"],
  [/\bbearer\s+[\w.~+/=-]+/gi, "Bearer …"],
  [/\b(token|api_?key|apikey|access_?key|secret|password|passwd|auth_?key|session)(["']?\s*[:=]\s*["']?)[^\s"'&,}]+/gi, "$1$2…"],
  [/\b(?:AIza|AQ\.|sk-|gh[pousr]_|eyJ)[\w.-]{12,}/g, "…"],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "…@…"],
  [/([a-z]:(?:\\\\|\\|\/)users(?:\\\\|\\|\/))[^\\/"'\]\r\n]+/gi, "%USERPROFILE%"],
  [/\b[0-9a-f]{40}\b/gi, "…"],
  // A media file name.
  [
    /[^\s"'[\](){}:=,/\\]+/g,
    (word) => {
      const ext = MEDIA_FILE.exec(word);
      return ext ? `….${ext[1]}` : word;
    },
  ],
  // Anything long enough to be a key.
  [/[\w-]{36,}/g, (word) => (/\d/.test(word) && /[a-z]/i.test(word) ? "…" : word)],
];

export function redact(line: string): string {
  let out = line.slice(0, MAX);
  for (const [pattern, to] of RULES) out = out.replace(pattern, to as string);
  return out;
}
