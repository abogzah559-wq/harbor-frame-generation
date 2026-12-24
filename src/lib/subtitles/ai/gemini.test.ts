import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPrompt, createGemini, GeminiError, parseAnswer, readError, type Http } from "./gemini";
import { rankModels, thinkingOrder } from "./models";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
beforeEach(() => {
  store.clear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const models = (...names: string[]) => ({
  status: 200,
  body: JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) }),
});
const reply = (l: string[], n: string[] = []) => ({
  status: 200,
  body: JSON.stringify({
    candidates: [{ content: { parts: [{ text: "hm", thought: true }, { text: JSON.stringify({ l, n }) }] } }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 40, totalTokenCount: 140 },
  }),
});
const refusal = (status: number, message: string, details: unknown[] = []) => ({ status, body: JSON.stringify({ error: { message, details } }) });
const job = { title: "T", lines: ["Hello.", "Bye, Tom."], names: new Map<string, string>(), before: [] };

describe("choice of model", () => {
  it("prefers small, new and finished text models", () => {
    const m = (name: string, methods = ["generateContent"]) => ({ name: `models/${name}`, methods });
    expect(
      rankModels([
        m("gemini-2.5-flash"), m("gemini-2.5-flash-lite"), m("gemini-3.5-flash-lite"), m("gemini-3.9-flash-lite-preview"),
        m("gemini-3.8-flash"), m("gemini-flash-lite-latest"), m("gemini-3.1-flash-image"), m("gemini-2.5-flash-preview-tts"),
        m("gemini-3.5-pro"), m("gemma-4-flash"), m("gemini-3.8-flash-live", ["bidiGenerateContent"]),
      ]),
    ).toEqual(["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-3.9-flash-lite-preview", "gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-2.5-flash"]);
  });

  it("copes with names that do not exist yet", () => {
    expect(rankModels([{ name: "models/gemini-7-spark", methods: ["generateContent"] }, { name: "models/gemini-7-pro", methods: ["generateContent"] }])).toEqual(["gemini-7-spark"]);
    expect(thinkingOrder("gemini-2.5-flash-lite")[0]).toBe("zero");
    expect(thinkingOrder("gemini-flash-lite-latest")[0]).toBe("minimal");
  });

  it("asks for the list once a day and moves on when a model is gone", async () => {
    const seen: string[] = [];
    const http: Http = async ({ url }) => {
      seen.push(url.split("/v1beta/")[1].split("?")[0]);
      if (url.includes("?pageSize")) return models("gemini-3.5-flash-lite", "gemini-3.1-flash-lite");
      return url.includes("3.5") ? refusal(404, "models/gemini-3.5-flash-lite is not found") : reply(["1|أهلاً.", "2|وداعاً."]);
    };
    let now = 0;
    const res = await createGemini("k", http, () => now).translate(job);
    expect(res.model).toBe("gemini-3.1-flash-lite");
    await createGemini("k", http, () => now).translate(job);
    now = 25 * 3600_000;
    await createGemini("k", http, () => now).translate(job);
    const lists = seen.filter((s) => s === "models").length;
    expect(lists).toBe(2);
    expect(seen.filter((s) => s.includes("3.5"))).toHaveLength(2);
  });

  it("lets a model without quota or capacity rest and asks the next", async () => {
    const asked: string[] = [];
    let now = 0;
    let refuseAll = false;
    const http: Http = async ({ url }) => {
      if (url.includes("?pageSize")) return models("gemini-3.5-flash-lite", "gemini-3.1-flash-lite");
      asked.push(url.includes("3.5") ? "A" : "B");
      if (asked.at(-1) === "A") return refusal(503, "This model is currently experiencing high demand.");
      return refuseAll ? refusal(429, "Quota exceeded", [{ retryDelay: "40s" }]) : reply(["1|أ", "2|ب"]);
    };
    const g = createGemini("k", http, () => now);
    expect((await g.translate(job)).model).toBe("gemini-3.1-flash-lite");
    await g.translate(job);
    expect(asked.join("")).toBe("ABB");
    now = 15_000;
    refuseAll = true;
    await expect(g.translate(job)).rejects.toMatchObject({ problem: "busy", retryMs: 15_000 });
    expect(asked.join("")).toBe("ABBAB");
  });

  it("lowers its demands when a thinking level is refused, and remembers", async () => {
    const levels: unknown[] = [];
    const http: Http = async ({ url, body }) => {
      if (url.includes("?pageSize")) return models("gemini-3.8-flash");
      const t = JSON.parse(body!).generationConfig.thinkingConfig?.thinkingLevel;
      levels.push(t);
      return t === "MINIMAL" ? refusal(400, "Thinking level MINIMAL is not supported for this model.") : reply(["1|أ", "2|ب"]);
    };
    const g = createGemini("k", http);
    await g.translate(job);
    await g.translate(job);
    expect(levels).toEqual(["MINIMAL", "LOW", "LOW"]);
  });
});

describe("request and answer", () => {
  it("is compact and carries names and context", () => {
    const names = new Map([["Tom", "توم"], ["Anna", "آنا"]]);
    expect(buildPrompt({ ...job, names, before: ["كيف حالك؟"] })).toBe("Title: T\nNames: Tom=توم\nBefore: كيف حالك؟\n1|Hello.\n2|Bye, Tom.");
  });

  it("puts lines in their place, wherever they are in the answer", () => {
    expect(parseAnswer('{"l":["2|ب","1|أ","9|ز","x"],"n":["Tom=توم","bad"]}', 3)).toEqual({ lines: ["أ", "ب", null], names: [["Tom", "توم"]] });
    expect(parseAnswer('```json\n{"l":["1|أ"]}\n```', 1).lines).toEqual(["أ"]);
  });

  it("saves what it can of a broken answer", () => {
    expect(parseAnswer('{"l":["1|قال \\"لا\\"","2|نعم","3|مقطو', 3).lines).toEqual(['قال "لا"', "نعم", null]);
    expect(parseAnswer("sorry", 2).lines).toEqual([null, null]);
  });

  it("understands refusals", () => {
    const day = [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }];
    expect(readError(429, refusal(429, "Quota exceeded", [{ retryDelay: "31s" }]).body)).toMatchObject({ problem: "quota", retryMs: 31_000 });
    expect(readError(429, refusal(429, "Quota exceeded", day).body)).toMatchObject({ problem: "quota", retryMs: 3_600_000 });
    expect(readError(429, refusal(429, "Quota exceeded, limit: 0, model: x").body)).toBe("model");
    expect(readError(400, refusal(400, "API key not valid. Please pass a valid API key.").body)).toMatchObject({ problem: "bad-key" });
    expect(readError(503, "<html>")).toMatchObject({ problem: "busy" });
  });

  it("reports a bad key already at the list", async () => {
    const g = createGemini("k", async () => refusal(400, "API key not valid."));
    await expect(g.translate(job)).rejects.toMatchObject({ problem: "bad-key" });
    await expect(g.translate(job)).rejects.toBeInstanceOf(GeminiError);
  });

  it("asks once about a refused key, however many texts wait, and again later", async () => {
    let now = 0;
    let asked = 0;
    const g = createGemini("bad", async () => (asked++, refusal(400, "API key not valid.")), () => now);
    await Promise.allSettled([g.translate(job), g.translate(job), g.translate(job)]);
    await expect(g.translate(job)).rejects.toMatchObject({ problem: "bad-key" });
    expect(asked).toBe(1);
    now = 6 * 60_000;
    await expect(g.translate(job)).rejects.toMatchObject({ problem: "bad-key" });
    expect(asked).toBe(2);
  });

  it("remembers a key that is refused while its list of models is known", async () => {
    let good = true;
    let asked = 0;
    const g = createGemini("k", async ({ url }) => {
      asked++;
      if (!good) return refusal(400, "API key expired. Please renew the API key.");
      return url.includes("?pageSize") ? models("gemini-3.5-flash-lite") : reply(["1|أ", "2|ب"]);
    });
    await g.translate(job);
    good = false;
    asked = 0;
    for (let i = 0; i < 4; i++) await expect(g.translate(job)).rejects.toMatchObject({ problem: "bad-key" });
    expect(asked).toBe(1);
  });

  it("counts tokens and leaves thoughts out", async () => {
    const g = createGemini("k", async ({ url }) => (url.includes("?pageSize") ? models("gemini-3.5-flash-lite") : reply(["1|أ", "2|ب"])));
    expect(await g.translate(job)).toMatchObject({ lines: ["أ", "ب"], usage: { input: 100, output: 40, total: 140, requests: 1 } });
  });
});
