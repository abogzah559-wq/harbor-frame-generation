// Renders src-tauri/installer/installer.nsi the way the Tauri bundler does, so
// the installer can be built and tested without building Harbor itself.
//
//   node tests/installer/render.mjs <outDir> --bundler <tauri-bundler crate>
//        --utils <folder with nsis_tauri_utils.dll> --app <stub harbor.exe>
//        [--template <installer.nsi>] [--conf <tauri.conf.json>]
//
// Then: makensis -INPUTCHARSET UTF8 -OUTPUTCHARSET UTF8 <outDir>/installer.nsi
//
// Needs the `handlebars` package on NODE_PATH.
import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(join(process.env.NODE_PATH || process.cwd(), "x.js"));
const Handlebars = require("handlebars");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = resolve(args[0]);
const bundler = join(resolve(flag("bundler")), "src/bundle/windows/nsis");
const confPath = resolve(flag("conf", join(root, "src-tauri/tauri.conf.json")));
const tauriDir = dirname(confPath);
const template = resolve(flag("template", join(root, "src-tauri/installer/installer.nsi")));
const app = resolve(flag("app"));

const conf = JSON.parse(readFileSync(confPath, "utf8"));
const nsis = conf.bundle.windows.nsis;
const inTauri = (p) => (p ? resolve(tauriDir, p) : undefined);

mkdirSync(out, { recursive: true });
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const writeBom = (path, data) => writeFileSync(path, Buffer.concat([BOM, Buffer.from(data)]));

for (const f of ["utils.nsh", "FileAssociation.nsh"]) writeBom(join(out, f), readFileSync(join(bundler, f)));

const languages = nsis.languages ?? ["English"];
const languageFiles = languages.map((lang) => {
  const custom = inTauri(nsis.customLanguageFiles?.[lang]);
  const from = custom ?? join(bundler, "languages", `${lang}.nsh`);
  const to = join(out, basename(from));
  writeBom(to, readFileSync(from));
  return to;
});

// A payload shaped like the real one: the app, files beside it, a sub-folder.
const payload = join(out, "payload");
mkdirSync(payload, { recursive: true });
const exe = join(payload, "harbor.exe");
copyFileSync(app, exe);
const filler = (name, mb) => {
  const p = join(payload, name);
  const buf = Buffer.alloc(mb * 1024 * 1024);
  let x = 0x9e3779b9;
  for (let i = 0; i < buf.length; i += 4) {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    buf.writeInt32LE(x | 0, i);
  }
  writeFileSync(p, buf);
  return p;
};
const size = Number(flag("payload-mb", "24"));
const resources = {
  [filler("libmpv-2.dll", Math.ceil(size / 2))]: ["", "libmpv-2.dll"],
  [filler("mpv.exe", Math.ceil(size / 4))]: ["", "mpv.exe"],
  [filler("fonts.bin", 1)]: ["fonts", "fonts\\harbor-test.bin"],
};
const binaries = {
  [filler("ffmpeg.exe", Math.ceil(size / 8))]: "ffmpeg.exe",
  [filler("ffprobe.exe", 1)]: "ffprobe.exe",
  [filler("yt-dlp.exe", 1)]: "yt-dlp.exe",
};

const license = join(out, "license_file");
if (conf.bundle.licenseFile) writeBom(license, readFileSync(inTauri(conf.bundle.licenseFile)));

const kb = [exe, ...Object.keys(resources), ...Object.keys(binaries)]
  .reduce((n, p) => n + statSync(p).size, 0) / 1024;

const data = {
  additional_plugins_path: resolve(flag("utils")),
  arch: "x64",
  bundle_id: conf.identifier,
  manufacturer: conf.bundle.publisher ?? conf.identifier.split(".")[1] ?? conf.identifier,
  product_name: conf.productName,
  short_description: "",
  long_description: "",
  homepage: conf.bundle.homepage ?? "",
  copyright: conf.bundle.copyright ?? "",
  version: conf.version,
  version_with_build: `${conf.version}.0`,
  allow_downgrades: conf.bundle.windows.allowDowngrades ?? true,
  license: conf.bundle.licenseFile ? license : undefined,
  installer_icon: inTauri(nsis.installerIcon),
  header_image: inTauri(nsis.headerImage),
  sidebar_image: inTauri(nsis.sidebarImage),
  installer_hooks: inTauri(nsis.installerHooks),
  start_menu_folder: nsis.startMenuFolder,
  minimum_webview2_version: nsis.minimumWebview2Version,
  compression: nsis.compression ?? "lzma",
  install_mode: nsis.installMode ?? "currentUser",
  languages,
  display_language_selector: Boolean(nsis.displayLanguageSelector && languages.length > 1),
  language_files: languageFiles,
  main_binary_name: "harbor",
  main_binary_path: exe,
  out_file: "nsis-output.exe",
  resources_ancestors: ["fonts"],
  resources_dirs: ["", "fonts"],
  resources,
  binaries,
  estimated_size: Math.round(kb),
  file_associations: conf.bundle.fileAssociations,
  deep_link_protocols: conf.plugins["deep-link"].desktop.schemes,
  webview2_installer_args: "/silent",
  install_webview2_mode: "downloadBootstrapper",
};

const escapes = { '"': '$\\"', $: "$$", "`": "$\\`", "\n": "$\\n", "\t": "$\\t", "\r": "$\\r" };
Handlebars.Utils.escapeExpression = (v) =>
  v === undefined || v === null ? "" : String(v).replace(/["$`\n\t\r]/g, (c) => escapes[c]);
Handlebars.registerHelper("or", (a, b) => (a ? a : b));
Handlebars.registerHelper("association-description", (d, ext) => d || `${String(ext).toUpperCase()} File`);
Handlebars.registerHelper("no-escape", (v) => new Handlebars.SafeString(String(v)));

const nsi = Handlebars.compile(readFileSync(template, "utf8").replace(/^\uFEFF/, ""))(data);
writeBom(join(out, "installer.nsi"), nsi);
console.log(join(out, "installer.nsi"));
