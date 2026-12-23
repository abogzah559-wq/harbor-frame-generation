/**
 * Removes what a log must not hold: links (only the host stays), tokens and
 * keys, info hashes, paths, file names and e-mail addresses. Boost's own files
 * keep their name. Applied to every line before it is written to a file.
 */

const MEDIA_FILE =
  /\.(mkv|mp4|m4v|avi|mov|m?ts|m2ts|webm|wmv|flv|mpe?g|vob|og[vmg]|3gp|divx|iso|strm|torrent|m3u8?|mk[as]|mp3|m4a|flac|wav|opus|aac|e?ac3|dts|srt|ass|ssa|vtt|sub|sup|smi|idx|nfo|zip|rar|7z)(?![a-z0-9])/gi;
/** Longest line worth reading; keeps every rule below fast. */
const MAX = 4000;

const RULES: Array<[RegExp, string | ((...m: string[]) => string)]> = [
  [/[a-z]:[\\/]+users[\\/]+[^"\r\n]*?[\\/]app\.harbor[\\/]+boost(?=[\\/])/gi, "%BOOST%"],
  // Any other path. Names may hold spaces, brackets and apostrophes, so it ends
  // where no Windows name can go on: at a double quote or the end of the line.
  [/(?:(?<![a-z0-9+.-])|(?<=\\[nrt]))[a-z]:[\\/][^"\r\n]*/gi, "<path>"],
  [/(?<=^|[\s"'(=,:])\\{2,4}(?![\\.])[^"\r\n]*/g, "<path>"],
  [/\blocal:(?=[^\s"])[^"\r\n]*/g, "local:…"],
  [/\bmagnet:\?[^\s"'<>\]]+/gi, "magnet:…"],
  // scheme://user:pass@host:port/path?query → scheme://host/…
  [
    /\b([a-z][a-z0-9+.-]{1,15}):\/\/(?:[^\s"'<>\]/@]*@)?(\[[0-9a-f:]+\]|[^\s"'<>\]/:?#\\]+)(?::\d+)?([/?#][^\s"'<>\]]*)?/gi,
    (_all, scheme, host, rest) => `${scheme}://${host}${rest && rest !== "/" ? "/…" : ""}`,
  ],
  [/\b(authorization|cookie|x-api-key)(["']?\s*[:=]\s*["']?)[^"'\r\n,}]+/gi, "$1$2…"],
  [/\bbearer\s+[\w.~+/=-]+/gi, "Bearer …"],
  [/(token|api_?key|access_?key|secret|password|passwd|pwd|auth_?key|session)(["']?\s*[:=]\s*["']?)[^\s"'&,}]+/gi, "$1$2…"],
  [/\b(?:AIza|AQ\.|sk-|gh[pousr]_|eyJ)[\w.-]{12,}/g, "…"],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "…@…"],
  [/\b[0-9a-f]{40}\b/gi, "…"],
  // A media file name, back to a character no file name can hold.
  [
    /[^"\\/:|<>*?\r\n]+/g,
    (part) => {
      const last = [...part.matchAll(MEDIA_FILE)].pop();
      return last ? `…${part.slice(last.index)}` : part;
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
