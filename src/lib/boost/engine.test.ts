import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A stand-in for mpv, the graphics card and Rust, driven by the test clock. */
class Pc {
  path = "https://srv.example.com/secret-token-1234567890/Some.Show.S01E01.mkv";
  props: Record<string, unknown> = {
    width: 1920, height: 1080, "container-fps": 23.976, "display-fps": 240, speed: 1, pause: "no",
    "paused-for-cache": "no", seeking: "no", "video-sync": "audio", "vsync-jitter": 0.01, "frame-drop-count": 0,
  };
  vf: string | null = null;
  adds: string[] = [];
  sets: Array<[string, unknown]> = [];
  log: string[] = [];
  /** Frames per second this card really generates at 1080p. */
  real = 60;
  calib = { gen720: 102.85, gen1080: 41.75, gen1080Uhd: 36, threads: 2, gpu: "RTX test 1.2.3" };
  calibrations = 0;
  gpu: (i: number) => number = () => 60;
  reads = 0;
  private pos = 100;
  private at = 0;

  /** Share of the needed frames that arrive in time. */
  rate() {
    const m = this.vf?.match(/(\d+)of(\d+)at(\d+)/);
    if (!m) return 1;
    const [num, den, rows] = m.slice(1).map(Number);
    const need = ((23.976 * num) / den) * (1 - 1 / num);
    return Math.min(1, (this.real * Math.pow(1080 / (rows || 1080), 2.2)) / need);
  }
  position() {
    const now = performance.now() / 1000;
    if (this.props.pause !== "yes") this.pos += (now - this.at) * this.rate();
    this.at = now;
    return this.pos;
  }
  seek(to: number) {
    this.position();
    this.pos = to;
  }
  invoke = async (cmd: string, a: Record<string, any> = {}): Promise<unknown> => {
    const get = (n: string) =>
      n === "time-pos" ? this.position() : n === "path" ? this.path : n === "vf" ? (this.vf ? `[{"label":"harborfg"}]` : "[]") : this.props[n];
    switch (cmd) {
      case "mpv_get_property":
        return get(a.name) ?? "";
      case "mpv_set_property":
        this.position();
        this.sets.push([a.name, a.value]);
        this.props[a.name] = a.value === true ? "yes" : a.value === false ? "no" : a.value;
        return;
      case "mpv_command":
        this.position();
        if (a.cmd[0] === "vf") {
          this.vf = a.cmd[1] === "add" ? a.cmd[2] : null;
          if (a.cmd[1] === "add") this.adds.push(a.cmd[2]);
        }
        return;
      case "boost_status":
        return { supported: true, runtime: true, rife: true, models: ["4.6"], shaders: true, primed: true, primeError: null };
      case "boost_calibration_cached":
        return null;
      case "boost_calibrate":
        this.calibrations++;
        return this.calib;
      case "boost_framegen_script":
        return `C:\\Users\\Me\\x\\${a.opts.num}of${a.opts.den}at${a.opts.maxHeight}.vpy`;
      case "boost_shader":
        return "C:\\x\\FSR.glsl";
      case "boost_screen":
        return { id: "\\\\.\\DISPLAY1", width: 2560, height: 1440, hz: 240, hdr: false, adapter: "" };
      case "boost_sample":
        return { props: Object.fromEntries(a.names.map((n: string) => [n, get(n)])), gpu: this.gpu(this.reads++), vramMb: 3000 };
      case "boost_report":
        this.log.push(...a.lines);
        return;
      case "harbor_process_memory":
        return { total: 9e8 };
      default:
        return null;
    }
  };
}

let pc: Pc;
let boost: typeof import("./index");

const minutes = (m: number) => vi.advanceTimersByTimeAsync(m * 60_000);
/** Output rate and rows of the filter mpv has now: "2of1at0" = ×2 at full size. */
const plan = () => pc.vf?.match(/\d+of\d+at\d+/)?.[0] ?? null;

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00") });
  vi.resetModules();
  pc = new Pc();
  const data = new Map<string, string>();
  const events = new EventTarget();
  const local = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal(
    "window",
    Object.assign(events, {
      localStorage: local,
      setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a),
      clearTimeout: (id: number) => clearTimeout(id),
      setInterval: (...a: Parameters<typeof setInterval>) => setInterval(...a),
      clearInterval: (id: number) => clearInterval(id),
    }),
  );
  vi.doMock("@tauri-apps/api/core", () => ({ invoke: (c: string, a: Record<string, unknown>) => pc.invoke(c, a) }));
  vi.doMock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
  vi.doMock("@/lib/platform", () => ({ isWindowsDesktop: () => true }));
  vi.doMock("@/lib/i18n", () => ({ t: (k: string) => k }));
  vi.doMock("@/lib/selfupdate", () => ({ HARBOR_BUILD: 14 }));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  boost = await import("./index");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function start() {
  const detach = boost.boostAttach();
  await boost.boostSetOn(true);
  await minutes(0.1);
  return detach;
}

describe("Boost on a simulated PC", () => {
  it("keeps one plan for a whole episode, whatever single GPU readings say", async () => {
    const base = [46, 52, 58, 65, 49, 61, 55];
    pc.gpu = (i) => (i % 8 === 3 ? 100 : base[i % base.length]);
    await start();
    await minutes(24);
    expect(pc.adds).toHaveLength(1);
    expect(plan()).toBe("2of1at0"); // 1080p, 48 fps
    expect(pc.calibrations).toBe(1);
    expect(pc.props["video-sync"]).toBe("display-resample");
  });

  it("steps down once when the card can't keep up, and starts the next episode there", async () => {
    pc.real = 20; // measured 41.75: something else is using the card
    pc.gpu = () => (pc.rate() < 1 ? 98 : 72);
    await start();
    await minutes(10);
    expect(pc.adds.length).toBe(2);
    expect(plan()).toBe("2of1at900");
    expect(pc.rate()).toBe(1);
    pc.path = "https://srv.example.com/secret-token-1234567890/Some.Show.S01E02.mkv";
    await minutes(10);
    expect(pc.adds.length).toBe(2);
    expect(plan()).toBe("2of1at900");
  });

  it("keeps GPU use under the user's limit", async () => {
    pc.real = 200;
    pc.gpu = () => (plan() === "2of1at0" ? 93 : 75);
    await start();
    await minutes(20);
    expect(plan()).toBe("2of1at900");
    expect(pc.adds).toHaveLength(2);
  });

  it("switches to Smooth when the card can't manage even the lightest step", async () => {
    pc.calib = { ...pc.calib, gen720: 8, gen1080: 3.6 };
    await start();
    expect(pc.vf).toBeNull();
    expect(pc.props.interpolation).toBe("yes");
  });

  it("ignores a stream that stalls", async () => {
    await start();
    for (let i = 0; i < 10; i++) {
      pc.props["paused-for-cache"] = "yes";
      pc.props.pause = "yes";
      await minutes(0.5);
      pc.props["paused-for-cache"] = "no";
      pc.props.pause = "no";
      await minutes(0.5);
    }
    expect(pc.adds).toHaveLength(1);
  });

  it("uses a card's spare room at the next episode, not in the middle of one", async () => {
    pc.calib = { ...pc.calib, gen720: 160, gen1080: 64 };
    pc.real = 200;
    pc.gpu = () => 40;
    await start();
    expect(plan()).toBe("2of1at0");
    await minutes(8);
    expect(pc.adds).toHaveLength(1);
    for (let e = 2; e < 5; e++) {
      pc.path = `https://srv.example.com/e${e}.mkv`;
      await minutes(8);
    }
    expect(plan()).toBe("5of2at0"); // 1080p, 60 fps
    expect(pc.adds).toHaveLength(2);
  });

  it("goes up at a pause after ten steady minutes", async () => {
    pc.calib = { ...pc.calib, gen720: 160, gen1080: 64 };
    pc.real = 200;
    pc.gpu = () => 35;
    await start();
    await minutes(11);
    expect(pc.adds).toHaveLength(1);
    pc.props.pause = "yes";
    await minutes(0.1);
    pc.props.pause = "no";
    await minutes(5);
    expect(plan()).toBe("5of2at0");
    expect(pc.adds).toHaveLength(2);
  });

  it("falls back to Smooth with a reason when RIFE fails, and back again when switched on anew", async () => {
    await start();
    window.dispatchEvent(new CustomEvent("harbor:vapoursynth-error", { detail: "vkAllocateMemory failed -2" }));
    await minutes(0.1);
    expect(pc.vf).toBeNull();
    expect(pc.props.interpolation).toBe("yes");
    expect(pc.log.some((l) => l.includes("[failed]") && l.includes("vkAllocateMemory"))).toBe(true);
    await boost.boostSetOn(false);
    expect(pc.props.interpolation).toBe("no");
    expect(pc.props["video-sync"]).toBe("audio");
    await boost.boostSetOn(true);
    await minutes(0.1);
    expect(pc.vf).not.toBeNull();
  });

  it("lets a variable-refresh screen follow the video, without a reload", async () => {
    pc.props["vsync-jitter"] = 0.9;
    pc.gpu = () => 60;
    await start();
    await minutes(3);
    expect(pc.props["video-sync"]).toBe("audio");
    expect(pc.adds).toHaveLength(1);
  });

  it("makes nothing for a video that already fills the screen", async () => {
    pc.props["container-fps"] = 59.94;
    pc.props["display-fps"] = 60;
    const screen = pc.invoke;
    pc.invoke = async (c, a) => (c === "boost_screen" ? { id: "A", width: 1920, height: 1080, hz: 60, hdr: false, adapter: "" } : screen(c, a));
    await start();
    await minutes(2);
    expect(pc.adds).toHaveLength(0);
  });

  it("writes a log that explains itself and names nothing private", async () => {
    await start();
    await minutes(1);
    const text = pc.log.join("\n");
    for (const tag of ["[start]", "[settings]", "[speed]", "[video]", "[plan]", "[play]"]) expect(text).toContain(tag);
    expect(text).toMatch(/\[play\] 00:\d\d:\d\d 1080p@48 delivered 100%/);
    expect(text).not.toMatch(/srv\.example|token|Some\.Show|Users\\Me/);
  });
});
