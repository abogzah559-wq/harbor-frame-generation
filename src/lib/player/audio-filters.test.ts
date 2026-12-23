import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAudioFilters } from "./audio-filters";

const { invoke, announceAudio } = vi.hoisted(() => ({ invoke: vi.fn(), announceAudio: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("./audio-reports", () => ({ announceAudio }));

/** An mpv that cannot build filters whose text contains one of `broken`. */
function mpv(broken: string[] = []) {
  const chains: string[] = [];
  invoke.mockImplementation(async (_: string, { cmd }: { cmd: string[] }) => {
    if (broken.some((b) => cmd[2].includes(b))) throw "mpv_command rc=-12";
    chains.push(cmd[2]);
  });
  return chains;
}
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  invoke.mockReset();
  announceAudio.mockReset();
});

describe("audio filters", () => {
  it("leaves mpv alone when no filter is on", async () => {
    const chains = mpv();
    const f = createAudioFilters();
    f.set({ normalize: false });
    f.set({ profile: "off" });
    await settle();
    expect(chains).toEqual([]);
  });

  it("sends both filters once, and nothing when nothing changed", async () => {
    const chains = mpv();
    const f = createAudioFilters();
    f.set({ normalize: true });
    f.set({ profile: "night" });
    await settle();
    f.set({ normalize: true });
    f.set({ profile: "night" });
    await settle();
    expect(chains).toHaveLength(1);
    expect(chains[0]).toMatch(/^dynaudnorm.*acompressor.*alimiter/);
    f.set({ normalize: false });
    f.set({ profile: "off" });
    await settle();
    expect(chains[1]).toBe("");
  });

  it("keeps the filters that work when one does not", async () => {
    const chains = mpv(["dynaudnorm"]);
    const f = createAudioFilters();
    f.set({ normalize: true });
    f.set({ profile: "bass" });
    await settle();
    expect(chains.at(-1)).toMatch(/^lavfi=\[bass.*alimiter/);
    expect(announceAudio).toHaveBeenCalledOnce();
    invoke.mockClear();
    f.set({ normalize: true });
    await settle();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("clears the chain when nothing works", async () => {
    const chains = mpv(["dynaudnorm", "alimiter"]);
    const f = createAudioFilters();
    f.set({ normalize: true });
    await settle();
    expect(chains.at(-1)).toBe("");
  });

  it("tries once more after the chain had to be cleared, then gives up", async () => {
    const chains = mpv();
    const f = createAudioFilters();
    f.set({ profile: "bass" });
    await settle();
    f.onCleared();
    await settle();
    expect(chains).toHaveLength(2);
    expect(announceAudio).not.toHaveBeenCalled();
    f.onCleared();
    f.set({ profile: "night" });
    await settle();
    expect(chains).toHaveLength(2);
    expect(announceAudio).toHaveBeenCalledOnce();
    f.reset();
    f.set({ profile: "bass" });
    await settle();
    expect(chains).toHaveLength(3);
  });

  it("blames no filter while mpv is not running", async () => {
    const chains = mpv();
    invoke.mockRejectedValueOnce("mpv not started");
    const f = createAudioFilters();
    f.set({ profile: "bass" });
    await settle();
    expect(announceAudio).not.toHaveBeenCalled();
    f.set({ profile: "bass" });
    await settle();
    expect(chains).toHaveLength(1);
  });
});
