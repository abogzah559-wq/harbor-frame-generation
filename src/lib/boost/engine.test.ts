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
  /** RTX HDR's own filters, by name. */
  rtx = new Set<string>();
  /** What the script and the shader were last asked for. */
  script: Record<string, unknown> = {};
  shader: Record<string, unknown> | null = null;
  log: string[] = [];
  /** Frames per second this card really generates at 1080p. */
  real = 60;
  calib = { gen720: 102.85, gen1080: 41.75, gen1080Uhd: 36, threads: 2, gpu: "RTX test 1.2.3" };
  calibrations = 0;
  /** Set to make a measurement take as long as this promise. */
  measuring: Promise<void> | null = null;
  vfWhileMeasuring: string[] = [];
  battery = false;
  gpu: (i: number) => number = () => 60;
  reads = 0;
  scripts = 0;
  /** What mpv says before a file is open and after it has ended: nothing about it. */
  idle = false;
  seeks: number[] = [];
  private pos = 100;
  private at = 0;

  /** Share of the needed frames that arrive in time. */
  rate() {
    const m = this.vf?.match(/(\d+)of(\d+)at(\d+)/);
    if (!m) return 1;
    const [num, den, rows] = m.slice(1).map(Number);
    const need = Number(this.props["container-fps"]) * Number(this.props.speed) * (num / den - 1 / den);
    return Math.min(1, (this.real * Math.pow(1080 / (rows || 1080), 2.2)) / need);
  }
  position() {
    const now = performance.now() / 1000;
    if (this.props.pause !== "yes") this.pos += (now - this.at) * this.rate() * Number(this.props.speed);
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
        if (a.cmd[0] === "seek") {
          this.seeks.push(a.cmd[1]);
          this.pos = a.cmd[1];
        }
        if (a.cmd[0] === "vf" && a.cmd[2].startsWith("@harborrtx")) {
          const [name] = a.cmd[2].split(":");
          if (a.cmd[1] === "add") this.rtx.add(name);
          else this.rtx.delete(name);
          return;
        }
        if (a.cmd[0] === "vf") {
          this.vf = a.cmd[1] === "add" ? a.cmd[2] : null;
          if (a.cmd[1] === "add") this.adds.push(a.cmd[2]);
          this.vfWhileMeasuring.push(a.cmd[1]);
        }
        return;
      case "boost_status":
        return { supported: true, runtime: true, rife: true, models: ["4.6"], shaders: true, primed: true, primeError: null };
      case "boost_calibration_cached":
        return null;
      case "boost_calibrate":
        this.calibrations++;
        this.vfWhileMeasuring = [];
        if (this.measuring) await this.measuring;
        return this.calib;
      case "boost_framegen_script":
        this.scripts++;
        this.script = a.opts;
        return `C:\\Users\\Me\\x\\${a.opts.num}of${a.opts.den}at${a.opts.maxHeight}.vpy`;
      case "boost_shader":
        this.shader = a;
        return "C:\\x\\FSR.glsl";
      case "boost_screen":
        return { id: "\\\\.\\DISPLAY1", width: 2560, height: 1440, hz: 240, hdr: false, adapter: "", battery: this.battery };
      case "boost_sample":
        return { props: this.idle ? { pause: "no", speed: "1" } : Object.fromEntries(a.names.map((n: string) => [n, get(n)])), gpu: this.gpu(this.reads++), vramMb: 3000 };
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
  vi.doMock("react", () => ({ useSyncExternalStore: (_: unknown, state: () => unknown) => state() }));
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

  it("gives the picture back when the card delivers nothing at all", async () => {
    await start();
    await minutes(1);
    pc.real = 0;
    pc.props.seeking = "yes"; // what mpv says until a first frame arrives
    await minutes(0.15);
    expect(pc.vf).not.toBeNull();
    await minutes(0.15);
    expect(pc.vf).toBeNull();
    expect(pc.props.interpolation).toBe("yes");
    expect(boost.useBoost().error).toContain("stopped answering");
  });

  it("does not take waiting for the network for a hung card", async () => {
    await start();
    pc.real = 0;
    Object.assign(pc.props, { seeking: "yes", "demuxer-via-network": "yes" });
    await minutes(2);
    expect(pc.vf).not.toBeNull();
    pc.props["demuxer-cache-duration"] = 30;
    await minutes(0.5);
    expect(pc.vf).toBeNull();
  });

  it("waits for a file that opens slowly, and leaves the end of a film alone", async () => {
    await start();
    await minutes(1);
    pc.idle = true;
    await minutes(1);
    expect(pc.vf).not.toBeNull();
    pc.idle = false;
    await minutes(1);
    expect(pc.vf).not.toBeNull();
    expect(boost.useBoost().error).toBeNull();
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
    // The way mpv writes it: one event per line, the cause near the end.
    for (const detail of ["Script evaluation failed:", "Python exception: vkAllocateMemory failed -2", "", "Traceback (most recent call last):", '  File "src/cython/vapoursynth.pyx", line 3121, in vapoursynth._vpy_evaluate', "vapoursynth.Error: vkAllocateMemory failed -2", "Creating filter 'vapoursynth' failed."]) {
      window.dispatchEvent(new CustomEvent("harbor:vapoursynth-error", { detail }));
    }
    await minutes(0.1);
    expect(pc.vf).toBeNull();
    expect(pc.props.interpolation).toBe("yes");
    expect(pc.log.some((l) => l.includes("[failed]") && l.includes("vkAllocateMemory"))).toBe(true);
    expect(boost.useBoost().error).toContain("ran out of memory");
    await boost.boostSetOn(false);
    expect(pc.props.interpolation).toBe("no");
    expect(pc.props["video-sync"]).toBe("audio");
    await boost.boostSetOn(true);
    await minutes(0.1);
    expect(pc.vf).not.toBeNull();
  });

  it("plans for the playback speed, and learns nothing wrong from it", async () => {
    pc.real = 45;
    await start();
    await minutes(4);
    pc.props.speed = 2; // 48 frames of film a second: nothing left to double at 1080p
    await minutes(2);
    expect(pc.rate()).toBe(1);
    pc.props.speed = 1;
    await minutes(2);
    expect(plan()).toBe("2of1at0");
    pc.path = "https://srv.example.com/e2.mkv";
    await minutes(4);
    expect(plan()).toBe("2of1at0");
    expect(pc.log.join("\n")).not.toContain("overload");
  });

  it("does not reload for a speed that is only passing through", async () => {
    await start();
    for (const speed of [1.25, 1.5, 1.75, 1]) {
      pc.props.speed = speed;
      await minutes(0.03);
    }
    await minutes(1);
    pc.props.speed = 1.25; // the same speed again, long after
    await minutes(0.04);
    pc.props.speed = 1;
    await minutes(1);
    expect(pc.adds).toHaveLength(1);
  });

  it("measures an idle card: the filter stays out until the result is in", async () => {
    await start();
    let finish = () => {};
    pc.measuring = new Promise((r) => (finish = r));
    const measured = boost.boostRecalibrate();
    await minutes(0.3); // the 2.5 s timer runs meanwhile
    expect(pc.vf).toBeNull();
    expect(pc.vfWhileMeasuring).toEqual([]);
    finish();
    await measured;
    await minutes(0.1);
    expect(pc.vf).not.toBeNull();
    expect(pc.calibrations).toBe(2);
  });

  it("says nothing when the player closes in the middle of a measurement", async () => {
    let finish = () => {};
    pc.measuring = new Promise((r) => (finish = r));
    const detach = boost.boostAttach();
    void boost.boostSetOn(true);
    await minutes(0.1);
    detach();
    pc.invoke = async (c) => {
      if (c.startsWith("mpv_")) throw new Error("mpv not started");
      return null;
    };
    finish();
    await minutes(0.1);
    expect(boost.useBoost().error).toBeNull();
    expect(boost.useBoost().fallback).toBe(false);
  });

  it("gives every new video its chance after some were too heavy", async () => {
    const good = pc.calib;
    pc.calib = { ...good, gen1080Uhd: 2 };
    Object.assign(pc.props, { width: 3840, height: 2160 });
    await start();
    for (let e = 2; e < 5; e++) {
      pc.path = `https://srv.example.com/uhd${e}.mkv`;
      await minutes(1);
      expect(pc.vf).toBeNull();
      expect(boost.useBoost().fallback).toBe(true);
    }
    Object.assign(pc.props, { width: 1920, height: 1080 });
    pc.path = "https://srv.example.com/hd.mkv";
    await minutes(1);
    expect(plan()).toBe("2of1at0");
    expect(boost.useBoost()).toMatchObject({ fallback: false, error: null });
  });

  it("goes straight to a step the card can hold when it slows down a lot", async () => {
    await start();
    await minutes(4);
    pc.real = 9;
    await minutes(2);
    expect(pc.adds).toHaveLength(2);
    expect(pc.rate()).toBeGreaterThan(0.95);
  });

  it("does not hold a card down for a week because the power was out", async () => {
    await start();
    await minutes(4);
    pc.battery = true;
    pc.real = 9;
    await minutes(5);
    expect(plan()).not.toBe("2of1at0");
    pc.battery = false;
    pc.real = 60;
    vi.setSystemTime(new Date("2026-12-24T12:00:00"));
    pc.path = "https://srv.example.com/e2.mkv";
    await minutes(5);
    expect(plan()).toBe("2of1at0");
  });

  it("takes the evening's game for what it is: free again the next day", async () => {
    await start();
    await minutes(4);
    const before = plan();
    // a game fills the card, but the frames still arrive in time
    pc.gpu = () => 99;
    pc.real = 400;
    await minutes(30);
    expect(plan()).not.toBe(before);
    // nothing lighter left: no more verdicts are stored
    let stored = 0;
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (k: string, v: string) => (k.includes("learned") && stored++, set(k, v));
    await minutes(5);
    expect(stored).toBe(0);

    vi.setSystemTime(new Date("2026-12-24T20:00:00"));
    pc.gpu = () => 45;
    for (const e of [2, 3]) {
      pc.path = `https://srv.example.com/e${e}.mkv`;
      await minutes(24);
    }
    expect(plan()).toBe(before);
  });

  it("shows nothing old once it is off, and explains a failed download", async () => {
    await start();
    window.dispatchEvent(new CustomEvent("harbor:vapoursynth-error", { detail: "vkAllocateMemory failed -2" }));
    await minutes(0.2);
    expect(boost.useBoost().fallback).toBe(true);
    await boost.boostSetOn(false);
    expect(boost.useBoost()).toMatchObject({ on: false, fallback: false, gpuNow: null, plan: null, error: null });

    const real = pc.invoke;
    pc.invoke = async (cmd, a) => {
      if (cmd === "boost_status") return { supported: true, runtime: false, rife: false, models: [], shaders: false, primed: false, primeError: null };
      if (cmd === "boost_install") throw "Python: error sending request for url (https://example.com/x.zip)";
      return real(cmd, a);
    };
    await boost.boostSetOn(true);
    expect(boost.useBoost()).toMatchObject({ on: false, error: expect.stringContaining("could not be downloaded") });
  });

  it("puts the viewer back when mpv restarts from the top, but leaves their own seeks alone", async () => {
    await start();
    const reload = async (then: number) => {
      pc.seek(2000);
      await minutes(0.1);
      await boost.boostSetOn(false);
      await boost.boostSetOn(true);
      pc.seek(then);
      pc.seeks = [];
      await minutes(0.3);
      return pc.seeks;
    };
    expect(await reload(0)).toEqual([expect.closeTo(2006, 0)]);
    expect(await reload(300)).toEqual([]);
  });

  it("asks for the script once per plan", async () => {
    await start();
    await minutes(20);
    expect(pc.scripts).toBe(1);
  });

  it("uses Smooth when mpv refuses, gives the rest back, and says why in the viewer's language", async () => {
    const real = pc.invoke;
    let tries = 0;
    pc.invoke = async (c, a: Record<string, any> = {}) => {
      if (c === "mpv_command" && a.cmd[0] === "vf" && a.cmd[1] === "add" && a.cmd[2].startsWith("@harborfg")) {
        tries++;
        throw new Error("vkCreateDevice failed -3");
      }
      return real(c, a);
    };
    pc.rtx = new Set(["@harborrtx", "@harborrtxfmt"]);
    boost.boostSetHost({ hwdec: "on", motionInterp: false, rtxHdr: true });
    await start();
    await minutes(5);
    expect(tries).toBe(3);
    expect([pc.rtx.size, pc.props.hwdec, pc.props.interpolation]).toEqual([2, "yes", "yes"]);
    expect(boost.useBoost()).toMatchObject({ on: true, fallback: true });
    expect(boost.useBoost().error ?? "").not.toMatch(/vkCreate/);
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

describe("each option of Boost", () => {
  /** The filter and what was asked for, with these options changed. */
  const run = async (profile: Partial<import("./config").BoostProfile>) => {
    pc.real = 400;
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, profile: { ...boost.DEFAULT_BOOST_CONFIG.profile, ...profile } });
    await start();
    return pc;
  };
  const filter = (name: string) => Number(pc.vf!.match(new RegExp(`${name}=(\\d+)`))![1]);

  it("the choices RIFE gets as they are", async () => {
    await run({ model: "4.6", flowScale: 50, sceneDetect: false, gpuId: 1, gpuThreads: 3 });
    expect(pc.script).toMatchObject({ model: "4.6", flowScale: 50, sceneDetect: false, gpuId: 1, gpuThreads: 3 });
  });

  it("the size RIFE works at", async () => {
    await run({ procRes: "720" });
    expect(plan()).toMatch(/at720$/);
  });

  it("the output rate: a multiple or a target", async () => {
    pc.calib = { ...pc.calib, gen720: 900, gen1080: 400 };
    await run({ fgMode: "fixed", multiplier: 3 });
    expect(plan()).toMatch(/^3of1/);
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, profile: { ...boost.DEFAULT_BOOST_CONFIG.profile, fgMode: "target", target: 120 } });
    await minutes(0.1);
    expect(plan()).toMatch(/^5of1/); // 24 x 5
  });

  it("the limit on the card", async () => {
    await run({ maxGpu: 95 });
    const high = boost.useBoost().plan!.gpu;
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, profile: { ...boost.DEFAULT_BOOST_CONFIG.profile, maxGpu: 50 } });
    await minutes(0.1);
    expect(boost.useBoost().plan!.gpu).toBeLessThan(high);
  });

  it("the head start", async () => {
    await run({ lookahead: 0 });
    const none = filter("concurrent-frames");
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, profile: { ...boost.DEFAULT_BOOST_CONFIG.profile, lookahead: 2 } });
    await minutes(0.1);
    expect(filter("concurrent-frames")).toBeGreaterThan(none);
  });

  it("the clock", async () => {
    await run({ sync: "audio" });
    expect(pc.props["video-sync"]).toBe("audio");
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, profile: { ...boost.DEFAULT_BOOST_CONFIG.profile, sync: "display" } });
    await minutes(0.1);
    expect(pc.props["video-sync"]).toBe("display-resample");
  });

  it("the sharpening and its strength", async () => {
    await run({ scalingType: "NIS", sharpness: 4 });
    expect(pc.shader).toMatchObject({ kind: "NIS", sharpness: 4 });
  });

  it("no frame generation, or the light kind", async () => {
    await run({ frameGeneration: "Off" });
    expect([pc.vf, pc.props.interpolation]).not.toContain("yes");
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, profile: { ...boost.DEFAULT_BOOST_CONFIG.profile, frameGeneration: "Smooth" } });
    await minutes(0.1);
    expect([pc.vf, pc.props.interpolation]).toEqual([null, "yes"]);
  });

  it("staying on for the next time", async () => {
    await run({});
    expect(localStorage.getItem("harbor.boost.on")).toBe("1");
    await boost.boostSaveConfig({ ...boost.DEFAULT_BOOST_CONFIG, remember: false });
    expect(localStorage.getItem("harbor.boost.on")).toBe("0");
  });
});

describe("Boost and the settings it stands in for", () => {
  const RTX = ["@harborrtx", "@harborrtxfmt"];

  it("RTX HDR waits while the filter runs and comes back after", async () => {
    pc.rtx = new Set(RTX);
    boost.boostSetHost({ hwdec: "auto", motionInterp: false, rtxHdr: true });
    await start();
    expect([pc.rtx.size, boost.boostRules()]).toEqual([0, { timing: true, filters: true }]);
    await boost.boostSetOn(false);
    expect([[...pc.rtx], boost.boostRules()]).toEqual([RTX, { timing: false, filters: false }]);
  });

  it("follows what was chosen meanwhile", async () => {
    boost.boostSetHost({ hwdec: "auto", motionInterp: false, rtxHdr: false });
    await start();
    boost.boostSetHost({ hwdec: "auto", motionInterp: true, rtxHdr: true });
    await boost.boostSetOn(false);
    expect([[...pc.rtx], pc.props.interpolation]).toEqual([RTX, "yes"]);

    await boost.boostSetOn(true);
    await minutes(0.1);
    boost.boostSetHost({ hwdec: "auto", motionInterp: false, rtxHdr: false });
    await boost.boostSetOn(false);
    expect([pc.rtx.size, pc.props.interpolation]).toEqual([0, "no"]);
  });

  it("a decoder that can't feed the filter is changed for as long as it runs", async () => {
    boost.boostSetHost({ hwdec: "on", motionInterp: false });
    await start();
    expect(pc.props.hwdec).toBe("auto-copy");
    await boost.boostSetOn(false);
    expect(pc.props.hwdec).toBe("yes");
  });
});
