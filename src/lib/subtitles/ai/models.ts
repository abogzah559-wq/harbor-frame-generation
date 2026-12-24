/** Which Gemini model to use, from the list the user's own key can see. */

export type ModelInfo = { name: string; methods: string[] };

const API = "https://generativelanguage.googleapis.com/v1beta";
const STORE_KEY = "harbor.ai-subs.models.v2";
const KEEP_MS = 24 * 3600 * 1000;
/** A refused key is not tried again for this long. */
const REFUSED_MS = 5 * 60_000;

/** Flash models made for something other than text in, text out. */
const OTHER_JOB = /image|tts|audio|live|embed|vision|robot|computer|transcri|omni|banana|veo|search|research|dialog|native|tuning|custom/;

function version(name: string): number {
  const m = /-(\d+)(?:\.(\d+))?(?:-|$)/.exec(name);
  return m ? +m[1] + +(m[2] ?? 0) / 100 : 0;
}

/**
 * Text models from cheapest to dearest family: "flash-lite" then "flash",
 * newest version first, finished ones before previews, and the "-latest"
 * names last. A list without either name still gives something to try.
 */
export function rankModels(list: ModelInfo[]): string[] {
  const usable = list
    .filter((m) => m.methods.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => n.startsWith("gemini") && !OTHER_JOB.test(n));
  const small = usable.filter((n) => /flash|lite/.test(n));
  const cost = (n: string) => (/lite/.test(n) ? 0 : 1);
  const rough = (n: string) => (/latest/.test(n) ? 2 : /preview|exp|-\d{3,}$/.test(n) ? 1 : 0);
  return (small.length > 0 ? small : usable.filter((n) => !/pro|ultra/.test(n)))
    .sort((a, b) => cost(a) - cost(b) || rough(a) - rough(b) || version(b) - version(a) || a.localeCompare(b))
    .slice(0, 6);
}

/** How little a model may think. Tried from the first; a refused one is remembered. */
export type Thinking = "minimal" | "low" | "zero" | "default";

export function thinkingOrder(model: string): Thinking[] {
  const v = version(model);
  // Versions before 3 take a budget instead of a level.
  return v > 0 && v < 3 ? ["zero", "default"] : ["minimal", "low", "default"];
}

export function thinkingConfig(t: Thinking): Record<string, unknown> {
  if (t === "default") return {};
  return { thinkingConfig: t === "zero" ? { thinkingBudget: 0 } : { thinkingLevel: t.toUpperCase() } };
}

type Saved = { at: number; key: string; models: string[]; thinking: Record<string, Thinking> };

export function hashText(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

function load(key: string, now: number): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as Saved | null;
    return s && s.key === hashText(key) && now - s.at < KEEP_MS && s.models.length > 0 ? s : null;
  } catch {
    return null;
  }
}

function save(s: Saved): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* asked again next time */
  }
}

function forget(): void {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* it is a day old at most */
  }
}

const refusal = (res: { status: number; body: string }) => Object.assign(new Error(res.body.slice(0, 300)), { status: res.status });

export type Get = (url: string, key: string) => Promise<{ status: number; body: string }>;

/** The models of this key and what each accepts, asked for once a day. */
export class ModelChoice {
  private saved: Saved | null = null;
  private asking: Promise<string[]> | null = null;
  private refused: { until: number; why: unknown } | null = null;

  constructor(
    private key: string,
    private get: Get,
    private now: () => number = Date.now,
  ) {}

  /** Throws `{ status }` when the list is refused. */
  async names(): Promise<string[]> {
    if (this.refused && this.now() < this.refused.until) throw this.refused.why;
    this.saved ??= load(this.key, this.now());
    if (this.saved) return this.saved.models;
    // Many texts are translated at a time: they all wait for one answer.
    this.asking ??= this.ask().finally(() => (this.asking = null));
    return this.asking;
  }

  private async ask(): Promise<string[]> {
    const all: ModelInfo[] = [];
    let page = "";
    do {
      const res = await this.get(`${API}/models?pageSize=1000${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`, this.key);
      if (res.status !== 200) {
        throw res.status < 429 ? this.refuse(res) : refusal(res);
      }
      const data = JSON.parse(res.body) as {
        models?: { name: string; supportedGenerationMethods?: string[] }[];
        nextPageToken?: string;
      };
      for (const m of data.models ?? []) all.push({ name: m.name, methods: m.supportedGenerationMethods ?? [] });
      page = data.nextPageToken ?? "";
    } while (page);
    this.saved = { at: this.now(), key: hashText(this.key), models: rankModels(all), thinking: {} };
    if (this.saved.models.length > 0) save(this.saved);
    return this.saved.models;
  }

  /** The key itself was turned away: whoever asks next is told so at once. */
  refuse(res: { status: number; body: string }): Error {
    const why = refusal(res);
    this.refused = { until: this.now() + REFUSED_MS, why };
    this.saved = null;
    forget();
    return why;
  }

  thinking(model: string): Thinking {
    return this.saved?.thinking[model] ?? thinkingOrder(model)[0];
  }

  /** The model refused this setting: use the next one. False when none is left. */
  refuseThinking(model: string): boolean {
    const order = thinkingOrder(model);
    const next = order[order.indexOf(this.thinking(model)) + 1];
    if (!next || !this.saved) return false;
    this.saved.thinking[model] = next;
    save(this.saved);
    return true;
  }

  /** The model does not answer this key: leave it out until the list is asked for again. */
  drop(model: string): void {
    if (!this.saved) return;
    this.saved.models = this.saved.models.filter((m) => m !== model);
    if (this.saved.models.length > 0) save(this.saved);
  }
}
