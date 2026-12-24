import { ANILIST_GRAPHQL_URL } from "./config";
import { getSession } from "./session";

export class AnilistApiError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`AniList HTTP ${status}: ${body.slice(0, 200)}`);
  }
}

type GraphqlResponse<T> = { data?: T; errors?: Array<{ message: string }> };

const MINUTE_MS = 60_000;
/** AniList takes 30 questions a minute; after more it refuses them all for a
 *  while. Lists and pictures leave some for what the user opens meanwhile. */
const MOST = { now: 28, later: 20 };
type When = keyof typeof MOST;
const TIMEOUT_MS = 12_000;
const TRIES = 3;

const waiting: Record<When, Array<() => void>> = { now: [], later: [] };
let sent: number[] = [];
let closedUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function letGo(): void {
  clearTimeout(timer);
  const at = Date.now();
  sent = sent.filter((t) => at - t < MINUTE_MS);
  for (const when of ["now", "later"] as const) {
    while (at >= closedUntil && sent.length < MOST[when] && waiting[when].length > 0) {
      sent.push(at);
      waiting[when].shift()!();
    }
  }
  if (waiting.now.length + waiting.later.length > 0) timer = setTimeout(letGo, Math.max(500, closedUntil - at));
}

const myTurn = (when: When): Promise<void> =>
  new Promise((go) => {
    waiting[when].push(go);
    letGo();
  });

/** After a refusal everybody waits, once. The app can read when AniList opens
 *  again, but not its "retry-after". */
function close(res: Response): void {
  const opens = Number(res.headers.get("x-ratelimit-reset")) * 1000 - Date.now();
  const wait = Number(res.headers.get("retry-after")) * 1000 || (opens > 0 ? opens : MINUTE_MS / 2);
  closedUntil = Math.max(closedUntil, Date.now() + Math.min(Math.max(wait, 1000), MINUTE_MS));
}

function doFetch(
  query: string,
  variables: Record<string, unknown>,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** `when`: "later" for what nobody waits for in front of the screen. */
export async function anilistRequest<T>(
  query: string,
  variables: Record<string, unknown> = {},
  accessToken?: string,
  skipAuth = false,
  when: When = "now",
): Promise<T> {
  const token = skipAuth ? null : accessToken ?? getSession()?.accessToken ?? null;
  let res: Response;
  for (let left = TRIES; ; ) {
    await myTurn(when);
    res = await doFetch(query, variables, token);
    if (res.status !== 429) break;
    close(res);
    if (--left === 0) break;
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AnilistApiError(res.status, body);
  }

  const json = (await res.json()) as GraphqlResponse<T>;
  if (json.errors && json.errors.length > 0) {
    throw new AnilistApiError(200, json.errors.map((e) => e.message).join("; "));
  }
  return json.data as T;
}
