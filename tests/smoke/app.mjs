/**
 * The installed Windows app, driven from outside through WebView2's debugging
 * port: the app itself holds no test code. The port is opened by a machine
 * policy, the only way an app that sets its own browser arguments leaves (the
 * workflow runs as administrator).
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const PORT = 9333;
const POLICY = "HKLM\\Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function until(what, f, seconds, every = 500) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      last = await f();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(every);
  }
  console.log(`     (waited ${seconds} s for ${what}; last: ${String(last).slice(0, 200)})`);
  return null;
}

/** The program in the folder it was installed to. */
export const program = (dir) => path.join(dir, fs.readdirSync(dir).find((f) => /^harbor\.exe$/i.test(f)) ?? "harbor.exe");

export function openPort() {
  execFileSync("reg", ["add", POLICY, "/v", "harbor.exe", "/d", `--remote-debugging-port=${PORT} --remote-allow-origins=*`, "/f"]);
}

export function closePort() {
  try {
    execFileSync("reg", ["delete", POLICY, "/v", "harbor.exe", "/f"]);
  } catch {
    /* never set */
  }
}

export async function launch(exe, ...args) {
  const app = spawn(exe, args, { stdio: "ignore" });
  let exit = null;
  app.on("exit", (code, signal) => (exit = code ?? signal));
  const browser = await until("the debugging port", () => chromium.connectOverCDP(`http://127.0.0.1:${PORT}`), 60);
  if (!browser) throw new Error(`the app did not open (exit code ${exit})`);
  const page = await until(
    "the main window",
    async () => {
      for (const p of browser.contexts().flatMap((c) => c.pages())) {
        if (await p.evaluate(() => window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label === "main").catch(() => false)) return p;
      }
    },
    40,
  );
  if (!page) throw new Error("no main window");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return {
    page,
    errors,
    running: () => exit == null,
    close: async () => {
      await browser.close().catch(() => {});
      app.kill();
      await until("the app to close", () => exit != null, 15);
      await sleep(2500);
    },
  };
}
