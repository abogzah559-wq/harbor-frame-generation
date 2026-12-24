/** Gemini requests: a compact numbered list in, the same numbers with Arabic out. */
import { invoke } from "@tauri-apps/api/core";
import { tidyArabic } from "./lines";
import { ModelChoice, thinkingConfig } from "./models";

const API = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 60_000;
export const MAX_NAMES = 30;

export type Http = (req: { url: string; method: "GET" | "POST"; key: string; body?: string; timeoutMs?: number }) => Promise<{ status: number; body: string }>;

const harborHttp: Http = ({ url, method, key, body, timeoutMs }) =>
  invoke<{ status: number; body: string }>("harbor_fetch", {
    args: { url, method, headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body, timeoutMs: timeoutMs ?? TIMEOUT_MS },
  });

export type GeminiProblem =
  | "bad-key" // refused for good
  | "quota" // out of requests; `retryMs` says for how long
  | "blocked" // this text is refused
  | "busy"; // network, overload or an unreadable answer

export class GeminiError extends Error {
  constructor(
    public problem: GeminiProblem,
    message: string,
    public retryMs = 0,
  ) {
    super(message);
  }
}

export type Usage = { input: number; output: number; thinking: number; total: number; requests: number };
export const noUsage: Usage = { input: 0, output: 0, thinking: 0, total: 0, requests: 0 };
export const addUsage = (a: Usage, b: Usage): Usage => ({
  input: a.input + b.input,
  output: a.output + b.output,
  thinking: a.thinking + b.thinking,
  total: a.total + b.total,
  requests: a.requests + b.requests,
});

const SYSTEM = `You write Arabic subtitles for films, series and anime.
Input: numbered lines "n|text". Translate each into natural, fluent, concise Modern Standard Arabic, by meaning and tone, not word for word.
Consecutive lines may form one sentence: keep each part on its own number.
Use the given names exactly. Write names in Arabic letters. No diacritics, no letter stretching, no notes.
Output JSON: "l" = every input number as "n|Arabic"; "n" = new character or place names as "Original=Arabic", at most 8.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    l: { type: "ARRAY", items: { type: "STRING" } },
    n: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["l"],
};

export type GeminiJob = {
  title: string;
  lines: string[];
  /** Original name to Arabic name. */
  names: Map<string, string>;
  /** The Arabic just before these lines. */
  before: string[];
};

export type GeminiAnswer = {
  /** One per input line, null when the model left it out. */
  lines: (string | null)[];
  names: [string, string][];
  usage: Usage;
  model: string;
};

export function buildPrompt(job: GeminiJob): string {
  const text = job.lines.join("\n").toLowerCase();
  // Only names that appear in these lines cost tokens.
  const names = [...job.names].filter(([from]) => text.includes(from.toLowerCase())).slice(-MAX_NAMES);
  return [
    job.title && `Title: ${job.title}`,
    names.length > 0 && `Names: ${names.map(([a, b]) => `${a}=${b}`).join("; ")}`,
    job.before.length > 0 && `Before: ${job.before.join(" / ")}`,
    ...job.lines.map((l, i) => `${i + 1}|${l}`),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Reads the answer, or whatever part of a broken one is whole. */
export function parseAnswer(text: string, count: number): { lines: (string | null)[]; names: [string, string][] } {
  const lines: (string | null)[] = new Array(count).fill(null);
  const names: [string, string][] = [];
  let l: unknown[] = [];
  let n: unknown[] = [];
  const body = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const data = JSON.parse(body);
    l = Array.isArray(data) ? data : Array.isArray(data?.l) ? data.l : [];
    n = Array.isArray(data?.n) ? data.n : [];
  } catch {
    for (const m of body.matchAll(/"(\d+\s*\|(?:[^"\\]|\\.)*)"/g)) {
      try {
        l.push(JSON.parse(`"${m[1]}"`));
      } catch {
        /* cut in the middle */
      }
    }
  }
  for (const item of l) {
    const m = /^\s*(\d+)\s*\|\s*([\s\S]+)$/.exec(String(item));
    const i = m ? +m[1] - 1 : -1;
    if (m && i >= 0 && i < count && lines[i] == null) lines[i] = tidyArabic(m[2]) || null;
  }
  for (const item of n) {
    const m = /^\s*([^=]{2,40}?)\s*=\s*(.{2,40}?)\s*$/.exec(String(item));
    if (m && /[A-Za-z]/.test(m[1])) names.push([m[1], tidyArabic(m[2])]);
  }
  return { lines, names };
}

type ApiError = { error?: { message?: string; details?: { retryDelay?: string; violations?: { quotaId?: string }[] }[] } };

/** What an error answer means. "model" and "thinking" are handled here, the rest by the caller. */
export function readError(status: number, body: string): GeminiError | "model" | "thinking" {
  let error: ApiError["error"];
  try {
    const data = JSON.parse(body) as ApiError | ApiError[];
    error = (Array.isArray(data) ? data[0] : data)?.error;
  } catch {
    /* status alone decides */
  }
  const text = error?.message ?? `HTTP ${status}`;
  const short = text.replace(/\s+/g, " ").slice(0, 160);
  if (status === 429) {
    const quota = (error?.details ?? []).flatMap((d) => d.violations ?? []).map((v) => v.quotaId ?? "");
    if (/limit: 0\b/.test(text)) return "model";
    const wait = parseFloat((error?.details ?? []).find((d) => d.retryDelay)?.retryDelay ?? "");
    const day = quota.some((q) => /PerDay/i.test(q));
    return new GeminiError("quota", short, day ? 60 * 60_000 : Math.max(20_000, (wait || 60) * 1000));
  }
  if (status === 401 || /api[_ ]key|unregistered callers|API has not been used|leaked/i.test(text)) return new GeminiError("bad-key", short);
  if (status === 400 && /think/i.test(text)) return "thinking";
  if (status === 404 || ((status === 400 || status === 403) && /model|not (?:found|supported|available)|no longer/i.test(text))) return "model";
  if (status === 403) return new GeminiError("bad-key", short);
  return new GeminiError("busy", short, 15_000);
}

export function createGemini(key: string, http: Http = harborHttp, now: () => number = Date.now) {
  /** Quota and load belong to one model: the others may still answer. */
  const resting = new Map<string, { until: number; why: GeminiError }>();
  const choice = new ModelChoice(key, (url, k) => http({ url, method: "GET", key: k, timeoutMs: 15_000 }), now);

  async function send(system: string, prompt: string, schema: object, maxOutput: number): Promise<{ text: string; usage: Usage; model: string }> {
    let models: string[];
    try {
      models = await choice.names();
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (!status) throw new GeminiError("busy", String(e).slice(0, 120), 15_000);
      const err = readError(status, (e as Error).message);
      throw err instanceof GeminiError ? err : new GeminiError("bad-key", `HTTP ${status}`);
    }
    for (let i = 0; i < 16; i++) {
      const model = models.find((m) => (resting.get(m)?.until ?? 0) <= now());
      if (!model) break;
      const body = JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: maxOutput,
          responseMimeType: "application/json",
          responseSchema: schema,
          ...thinkingConfig(choice.thinking(model)),
        },
      });
      let res: { status: number; body: string };
      try {
        res = await http({ url: `${API}/models/${model}:generateContent`, method: "POST", key, body });
      } catch (e) {
        throw new GeminiError("busy", String(e).slice(0, 120), 10_000);
      }
      if (res.status !== 200) {
        const err = readError(res.status, res.body);
        if (err === "thinking" && choice.refuseThinking(model)) continue;
        if (typeof err === "string") {
          console.warn(`[ai-sub] ${model} not usable: ${res.status}`);
          choice.drop(model);
          models = models.filter((m) => m !== model);
          continue;
        }
        if (err.problem === "bad-key") choice.refuse(res);
        if (err.problem !== "quota" && res.status < 500) throw err;
        console.warn(`[ai-sub] ${model} rests ${Math.round(err.retryMs / 1000)} s: ${res.status}`);
        resting.set(model, { until: now() + err.retryMs, why: err });
        continue;
      }
      const data = JSON.parse(res.body) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
        promptFeedback?: { blockReason?: string };
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; totalTokenCount?: number };
      };
      const c = data.candidates?.[0];
      const text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
      const u = data.usageMetadata ?? {};
      if (!text.trim()) {
        const why = data.promptFeedback?.blockReason ?? c?.finishReason ?? "empty";
        throw new GeminiError(/SAFETY|PROHIBITED|BLOCK|RECITATION|OTHER/.test(why) ? "blocked" : "busy", why, 10_000);
      }
      return {
        text,
        model,
        usage: {
          input: u.promptTokenCount ?? 0,
          output: u.candidatesTokenCount ?? 0,
          thinking: u.thoughtsTokenCount ?? 0,
          total: u.totalTokenCount ?? 0,
          requests: 1,
        },
      };
    }
    const next = models.map((m) => resting.get(m)).sort((a, b) => (a?.until ?? 0) - (b?.until ?? 0))[0];
    if (next) throw new GeminiError(next.why.problem, next.why.message, Math.max(1000, next.until - now()));
    throw new GeminiError("bad-key", "no usable model");
  }

  return {
    async translate(job: GeminiJob): Promise<GeminiAnswer> {
      const chars = job.lines.reduce((n, l) => n + l.length, 0);
      const { text, usage, model } = await send(SYSTEM, buildPrompt(job), SCHEMA, 600 + job.lines.length * 25 + chars);
      return { ...parseAnswer(text, job.lines.length), usage, model };
    },
    /** One text with other instructions; null when the answer is empty. */
    async single(system: string, text: string): Promise<string | null> {
      const { text: out } = await send(system, text, { type: "ARRAY", items: { type: "STRING" } }, 600 + text.length * 2);
      try {
        const first = (JSON.parse(out) as unknown[])[0];
        return typeof first === "string" && first.trim() ? first.trim() : null;
      } catch {
        return null;
      }
    },
  };
}

export type Gemini = ReturnType<typeof createGemini>;

let latest: { key: string; gemini: ReturnType<typeof createGemini> } | null = null;

/** One for everything that is translated with a key: what it learned about the
 *  key and its models counts for all of it. */
export function geminiFor(key: string): ReturnType<typeof createGemini> {
  if (latest?.key !== key) latest = { key, gemini: createGemini(key) };
  return latest.gemini;
}
