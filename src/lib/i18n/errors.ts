/**
 * What went wrong, said to the viewer in Arabic. Errors come from Windows, the
 * player, the network and the services in English and often as code: known ones
 * get their own sentence, the rest a general one, and the raw text goes to the
 * log.
 */
import { diag } from "@/lib/diag-log";
import { t } from "./translate";

/** Order matters: the most exact comes first. $1 fills {n}. */
const KNOWN: Array<[RegExp, string]> = [
  [/Playlist is too large \(([\d.]+) MB\)/i, "The playlist is too large ({n} MB). The limit is 80 MB."],
  [/not an M3U playlist/i, "That address did not answer with a channel list. Check the link."],
  [/Failed reading playlist body/i, "The channel list stopped loading half way. Try again."],
  [/Profile data is too large \(([\d.]+) MB\)/i, "The profile is too large ({n} MB). Remove icons you don't use or delete an old profile, then try again."],
  [/Unsupported profile version/i, "This profile comes from another version of Harbor. Update Harbor or pick an older profile."],
  [/EPG exceeds/i, "The guide file is larger than 200 MB."],
  [/Trakt.*HTTP (\d{3})|trakt.*: (\d{3})/i, "Trakt answered with an error ({n}). Try again shortly."],
  [/GitHub answered (\d{3})/i, "GitHub answered with an error ({n}). Try again shortly."],
  [/quota|\b429\b|rate.?limit|too many requests/i, "Too many requests. Wait a minute and try again."],
  [/\b(?:HTTP|status|error|failed|answered|returned|fetch|list|get|categories|rising|request)\W{0,3}(?:failed\W{0,3})?(401|403)\b/i, "The service refused the request ({n}). Check your account or key."],
  [/\b(?:HTTP|status|error|failed|answered|returned|fetch|list|get|categories|rising|request)\W{0,3}(?:failed\W{0,3})?(404|410)\b/i, "The service has nothing at that address ({n})."],
  [/\b(?:HTTP|status|error|failed|answered|returned|fetch|list|get|categories|rising|request)\W{0,3}(?:failed\W{0,3})?(5\d\d)\b/i, "The service is having trouble right now ({n}). Try again shortly."],
  [/\bHTTP (\d{3})\b/i, "The service answered with an error ({n})."],
  [/no space|disk (?:is )?full|os error (?:112|39)\b|enough space/i, "The disk is full."],
  [/access is denied|permission|EACCES|os error 5\b|forbidden path/i, "Windows blocked access to that file or folder."],
  [/used by another process|os error 3[23]\b/i, "Another program is using that file."],
  [/ffmpeg|ffprobe|palette/i, "The video converter (ffmpeg) could not finish."],
  [/mpv binary|mpv is required|spawn mpv/i, "The player (mpv) is missing on this device."],
  [/time[d]?[ -]?out|deadline|took too long|no answer/i, "It took too long to answer. Try again."],
  [/abort|cancel/i, "The request was stopped."],
  [/certificate|\bssl\b|\btls\b/i, "The connection to the service is not secure, so it was stopped."],
  [/failed to fetch|fetch failed|load failed|network|\bdns\b|resolve host|connect|refused|unreachable|offline|error sending request|\b(?:request|send|client|stream):/i, "Couldn't reach the service. Check your connection."],
  [/does not exist|not found|no such file|missing|os error [23]\b/i, "The file it needs was not found."],
  [/\bjson\b|parse|unexpected token|unexpected end|decode|not valid|wasn't valid|malformed/i, "The answer could not be read."],
  [/\b(?:write|rename|create dir|create folder|create|open|copy|mkdir|move)\b.*:/i, "Couldn't write the file on this device."],
];

const logged = new Set<string>();

function keep(raw: string) {
  if (!raw || logged.has(raw)) return;
  logged.add(raw);
  diag("[shown as Arabic]", raw);
}

function rawText(error: unknown): string {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : error == null ? "" : String(error);
  return text.replace(/^(?:\w*Error:\s*)+/, "").trim();
}

/** @param fallback the sentence when nothing is known about the error (an English key). */
export function errorText(error: unknown, fallback = "Something went wrong."): string {
  const raw = rawText(error);
  if (!raw) return t(fallback);
  // Names of folders and files may be Arabic while the message is not.
  const said = raw.replace(/"[^"]*"|'[^']*'|`[^`]*`|\b[a-z]:\\.*?(?=: |$)|(?:^|\s)\/\S+/gi, "");
  if (/[\u0600-\u06FF]/.test(said)) return raw;
  const own = t(raw);
  if (own !== raw) return own;
  keep(raw);
  for (const [pattern, key] of KNOWN) {
    const hit = pattern.exec(raw);
    if (hit) return t(key, { n: hit.slice(1).find(Boolean) ?? "" });
  }
  return t(fallback);
}
