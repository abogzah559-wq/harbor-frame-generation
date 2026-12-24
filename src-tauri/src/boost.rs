//! Harbor Boost: built-in frame generation (RIFE, via VapourSynth inside mpv)
//! and GPU upscaling (FSR / NIS / CAS mpv shaders). No external program runs:
//! everything happens inside Harbor's own mpv.
//!
//! Runtime layout (downloaded on demand, ~60 MB + one model):
//!   %LOCALAPPDATA%\app.harbor\boost\
//!     vs\            embeddable Python 3.12 + VapourSynth wheel
//!     rife\          librife.dll (comes with Harbor, see SHIPPED) + models\<model>\flownet.{bin,param}
//!     shaders\       FSR.glsl, NVScaler.glsl, CAS-scaled.glsl (+ generated variants)
//!     scripts\       generated .vpy
//!     calib.json     measured RIFE speeds
//!     boost-log.txt, player-log.txt (boost/log.rs)

pub mod gpu;
pub mod log;

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const PY_URL: &str = "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip";
const PY_PTH: &str = "python312._pth";
const VS_URL: &str =
    "https://github.com/vapoursynth/vapoursynth/releases/download/R79/VapourSynth64-Portable-R79.zip";
const RIFE_DLL_URL: &str =
    "https://github.com/styler00dollar/VapourSynth-RIFE-ncnn-Vulkan/releases/download/r9_mod_v33/librife_windows_x86-64.dll";
const RIFE_MODELS_BASE: &str =
    "https://raw.githubusercontent.com/styler00dollar/VapourSynth-RIFE-ncnn-Vulkan/c3ec6aabc07c8fa37a4f58d7fed9e2ad1fc1b13f/models";

/// The folder next to harbor.exe with the RIFE plugin Harbor builds itself
/// (.github/workflows/rife-plugin.yml) and the C++ runtime that VapourSynth and
/// the plugin need, for a Windows that does not have it.
const SHIPPED: &str = "boost";
const CPP_RUNTIME: &[&str] = &["msvcp140.dll", "msvcp140_atomic_wait.dll", "vcomp140.dll"];

/// (id used by the UI, plugin model index, folder name)
const MODELS: &[(&str, u32, &str)] = &[
    ("4.6", 23, "rife-v4.6_ensembleFalse"),
    ("4.22-lite", 65, "rife-v4.22_lite_ensembleFalse"),
    ("4.25-lite", 70, "rife-v4.25-lite_ensembleFalse"),
    ("4.26", 72, "rife-v4.26_ensembleFalse"),
];

/// (kind, url, file name, sharpness #define, maps UI 0..10 to the shader's own range)
const SHADERS: &[(&str, &str, &str, &str)] = &[
    (
        "FSR",
        "https://gist.github.com/agyild/82219c545228d70c5604f865ce0b0ce5/raw/2623d743b9c23f500ba086f05b385dcb1557e15d/FSR.glsl",
        "FSR.glsl",
        "SHARPNESS",
    ),
    (
        "NIS",
        "https://gist.github.com/agyild/7e8951915b2bf24526a9343d951db214/raw/05f00864228871ffd157daa9beb2db8fa7412cfa/NVScaler.glsl",
        "NVScaler.glsl",
        "SHARPNESS",
    ),
    (
        "CAS",
        "https://gist.github.com/agyild/bbb4e58298b2f86aa24da3032a0d2ee6/raw/10e4ca1b6ef173b64391ce2c81b9a95fcd095931/CAS-scaled.glsl",
        "CAS-scaled.glsl",
        "SHARPENING",
    ),
];

static PRIMED: Mutex<Option<Result<(), String>>> = Mutex::new(None);
static INSTALL_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn root() -> Option<PathBuf> {
    std::env::var("LOCALAPPDATA")
        .ok()
        .map(|p| PathBuf::from(p).join("app.harbor").join("boost"))
}

fn vs_dir(r: &Path) -> PathBuf {
    r.join("vs")
}
fn rife_dir(r: &Path) -> PathBuf {
    r.join("rife")
}
fn shader_dir(r: &Path) -> PathBuf {
    r.join("shaders")
}

fn find_vsscript(r: &Path) -> Option<PathBuf> {
    let p = vs_dir(r).join("Lib").join("site-packages").join("vapoursynth");
    let entries = std::fs::read_dir(&p).ok()?;
    for e in entries.flatten() {
        let n = e.file_name().to_string_lossy().to_ascii_lowercase();
        if n == "vsscript.dll" {
            return Some(e.path());
        }
    }
    None
}

fn runtime_ready(r: &Path) -> bool {
    vs_dir(r).join("python.exe").is_file() && vs_dir(r).join("python3.dll").is_file() && find_vsscript(r).is_some()
}

fn model_entry(id: &str) -> &'static (&'static str, u32, &'static str) {
    MODELS.iter().find(|m| m.0 == id).unwrap_or(&MODELS[0])
}

fn model_ready(r: &Path, id: &str) -> bool {
    let m = model_entry(id);
    let d = rife_dir(r).join("models").join(m.2);
    d.join("flownet.bin").is_file() && d.join("flownet.param").is_file()
}

/// The plugin is there, or comes with Harbor and is put there before its first use.
fn rife_ready(r: &Path) -> bool {
    rife_dir(r).join("librife.dll").is_file() || shipped("librife.dll").is_some()
}

fn shipped_dir() -> Option<PathBuf> {
    Some(std::env::current_exe().ok()?.parent()?.join(SHIPPED))
}

fn shipped(file: &str) -> Option<PathBuf> {
    shipped_dir().map(|d| d.join(file)).filter(|p| p.is_file())
}

/// Puts the plugin that comes with Harbor next to its models, also over an
/// older one that was downloaded.
fn place_plugin(r: &Path) -> Result<(), String> {
    let Some(from) = shipped("librife.dll") else { return Ok(()) };
    let plugin = rife_dir(r).join("librife.dll");
    replace_if_other(&from, &plugin).or_else(|e| {
        if !plugin.is_file() {
            return Err(e);
        }
        log::boost_report(vec![format!("[start] the plugin of an earlier version could not be replaced and stays in use: {e}")]);
        Ok(())
    })
}

/// Puts the C++ runtime next to python.exe when Windows has none, or one older
/// than the plugin was built with. All three files or none: they belong
/// together. Files that are there already follow the plugin, because python.exe
/// finds them before those of Windows. Only before anything is loaded from
/// there. True when Windows' own do not do.
fn place_runtime(ours: &Path, system: &Path, vs: &Path) -> Result<bool, String> {
    let lacks = CPP_RUNTIME.iter().any(|f| file_version(&system.join(f)) < file_version(&ours.join(f)));
    if !lacks && !CPP_RUNTIME.iter().any(|f| vs.join(f).is_file()) {
        return Ok(false);
    }
    for file in CPP_RUNTIME.iter().filter(|f| ours.join(f).is_file()) {
        let to = vs.join(file);
        if let Err(e) = replace_if_other(&ours.join(file), &to) {
            log::boost_report(vec![format!("[start] {file} could not be put in place: {e}")]);
            if !to.is_file() {
                // An older one is better than no Boost: it did for the plugin before this one.
                return if CPP_RUNTIME.iter().all(|f| system.join(f).is_file()) { Ok(false) } else { Err(e) };
            }
        }
    }
    Ok(lacks)
}

/// The version in a program file (VS_FIXEDFILEINFO), as Windows shows it.
fn file_version(file: &Path) -> Option<[u32; 2]> {
    let bytes = std::fs::read(file).ok()?;
    let info = bytes.windows(8).position(|w| w == [0xbd, 0x04, 0xef, 0xfe, 0, 0, 1, 0])?;
    let word = |at: usize| bytes.get(info + at..info + at + 4)?.try_into().ok().map(u32::from_le_bytes);
    Some([word(8)?, word(12)?])
}

/// Several tasks, and several Harbors that start together, may do this at once.
fn replace_if_other(from: &Path, to: &Path) -> Result<(), String> {
    replace_with(from, to, |a, b| std::fs::rename(a, b))
}

fn replace_with(from: &Path, to: &Path, rename: impl Fn(&Path, &Path) -> std::io::Result<()>) -> Result<(), String> {
    static ONE_BY_ONE: Mutex<()> = Mutex::new(());
    let _turn = ONE_BY_ONE.lock();
    let new = std::fs::read(from).map_err(|e| format!("read {}: {e}", from.display()))?;
    let there = || std::fs::read(to).is_ok_and(|old| old == new);
    let aside = to.with_extension("old");
    if there() {
        let _ = std::fs::remove_file(aside);
        return Ok(());
    }
    if let Some(p) = to.parent() {
        std::fs::create_dir_all(p).map_err(|e| format!("create {}: {e}", p.display()))?;
    }
    let part = to.with_extension(format!("part{}", std::process::id()));
    let placed = std::fs::write(&part, &new).map_err(|e| format!("write {}: {e}", part.display())).and_then(|()| {
        if rename(&part, to).is_ok() {
            return Ok(());
        }
        // Windows does not write over a program file in use, but lets it be renamed.
        let _ = rename(to, &aside);
        rename(&part, to).map_err(|e| format!("move {}: {e}", to.display()))
    });
    if placed.is_err() {
        let _ = std::fs::remove_file(&part);
        // The old one still works. It can also be missing since an earlier start
        // that ended between the two renames.
        if !to.is_file() {
            let _ = rename(&aside, to);
        }
    }
    placed.or_else(|e| if there() { Ok(()) } else { Err(e) })
}

// ---------------------------------------------------------------------------
// VSScript priming (same approach Harbor uses for SVP's VapourSynth)
// ---------------------------------------------------------------------------

#[cfg(windows)]
fn load_dll(p: &Path) -> Result<(), u32> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::System::LibraryLoader::{LoadLibraryExW, LOAD_WITH_ALTERED_SEARCH_PATH};
    let w: Vec<u16> = p.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    unsafe {
        LoadLibraryExW(PCWSTR(w.as_ptr()), None, LOAD_WITH_ALTERED_SEARCH_PATH)
            .map(|_| ())
            .map_err(|e| (e.code().0 as u32) & 0xffff)
    }
}

#[cfg(windows)]
fn crt_putenv(key: &str, value: &str) {
    use windows::core::{s, PCWSTR};
    use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
    let entry: Vec<u16> = format!("{}={}", key, value).encode_utf16().chain(std::iter::once(0)).collect();
    for module in ["ucrtbase.dll\0", "msvcrt.dll\0"] {
        let mw: Vec<u16> = module.encode_utf16().collect();
        unsafe {
            let Ok(h) = GetModuleHandleW(PCWSTR(mw.as_ptr())) else { continue };
            if let Some(p) = GetProcAddress(h, s!("_wputenv")) {
                let f: unsafe extern "C" fn(*const u16) -> i32 = std::mem::transmute(p);
                let _ = f(entry.as_ptr());
            }
        }
    }
}

/// Point mpv's VapourSynth filter at Harbor's own runtime. Returns true when
/// the runtime is installed and was primed (then SVP's runtime is skipped).
pub fn prime_env() -> bool {
    let Some(r) = root() else { return false };
    if !runtime_ready(&r) {
        return false;
    }
    let result = prime_inner(&r);
    let ok = result.is_ok();
    if let Ok(mut g) = PRIMED.lock() {
        *g = Some(result);
    }
    ok
}

fn prime_inner(r: &Path) -> Result<(), String> {
    let vs = vs_dir(r);
    let script = find_vsscript(r).ok_or("VSScript.dll missing")?;
    let ours = shipped_dir().unwrap_or_default();
    let system = PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_default()).join("System32");
    let own_runtime = place_runtime(&ours, &system, &vs)?;
    #[cfg(not(windows))]
    let _ = own_runtime;
    let script_dir = script.parent().map(Path::to_path_buf).unwrap_or_default();
    let current = std::env::var("PATH").unwrap_or_default();
    let mut add = Vec::new();
    for d in [&vs, &script_dir] {
        let s = d.to_string_lossy().into_owned();
        if !current.split(';').any(|p| p.eq_ignore_ascii_case(&s)) {
            add.push(s);
        }
    }
    if !add.is_empty() {
        std::env::set_var("PATH", format!("{};{}", add.join(";"), current));
    }
    let script_str = script.to_string_lossy().into_owned();
    std::env::set_var("VSSCRIPT_PATH", &script_str);
    #[cfg(windows)]
    {
        crt_putenv("VSSCRIPT_PATH", &script_str);
        // The plugin asks for these by name and gets the ones already loaded.
        if own_runtime {
            for name in ["vcruntime140.dll", "vcruntime140_1.dll"].iter().chain(CPP_RUNTIME) {
                let _ = load_dll(&vs.join(name));
            }
        }
        for name in ["python3.dll", "python312.dll"] {
            let _ = load_dll(&vs.join(name));
        }
        let _ = load_dll(&script_dir.join("VapourSynth.dll"));
        load_dll(&script).map_err(|c| format!("VSScript.dll failed to load (0x{:x})", c))?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    step: String,
    done: u64,
    total: u64,
}

async fn download(app: &tauri::AppHandle, client: &reqwest::Client, url: &str, dest: &Path, step: &str) -> Result<(), String> {
    use tauri::Emitter;
    if let Some(p) = dest.parent() {
        std::fs::create_dir_all(p).map_err(|e| format!("create {}: {e}", p.display()))?;
    }
    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("{step}: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("{step}: HTTP {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(0);
    let tmp = dest.with_extension("part");
    let mut buf: Vec<u8> = Vec::with_capacity(total as usize);
    let mut last = 0u64;
    while let Some(chunk) = resp.chunk().await.map_err(|e| format!("{step}: {e}"))? {
        buf.extend_from_slice(&chunk);
        let done = buf.len() as u64;
        if done - last > 512 * 1024 || done == total {
            last = done;
            let _ = app.emit("boost-progress", Progress { step: step.to_string(), done, total });
        }
    }
    if buf.is_empty() {
        return Err(format!("{step}: empty download"));
    }
    std::fs::write(&tmp, &buf).map_err(|e| format!("write {}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, dest).map_err(|e| format!("move {}: {e}", dest.display()))
}

/// Extract a zip (or .whl) with Windows' built-in bsdtar.
fn extract(archive: &Path, into: &Path) -> Result<(), String> {
    std::fs::create_dir_all(into).map_err(|e| format!("create {}: {e}", into.display()))?;
    let mut cmd = std::process::Command::new("tar");
    cmd.arg("-xf").arg(archive).arg("-C").arg(into);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let out = cmd.output().map_err(|e| format!("tar: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "extract {}: {}",
            archive.display(),
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(())
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("Harbor")
        .build()
        .map_err(|e| e.to_string())
}

async fn install_runtime(app: &tauri::AppHandle, r: &Path, c: &reqwest::Client) -> Result<(), String> {
    let vs = vs_dir(r);
    let dl = r.join("downloads");
    let py_zip = dl.join("python-embed.zip");
    let vs_zip = dl.join("vapoursynth-portable.zip");
    download(app, c, PY_URL, &py_zip, "Python").await?;
    download(app, c, VS_URL, &vs_zip, "VapourSynth").await?;
    let _ = std::fs::remove_dir_all(&vs);
    extract(&py_zip, &vs)?;
    // Let the embedded interpreter see site-packages.
    let pth = vs.join(PY_PTH);
    let mut text = std::fs::read_to_string(&pth).unwrap_or_default();
    if !text.lines().any(|l| l.trim() == "Lib\\site-packages") {
        if !text.ends_with('\n') && !text.is_empty() {
            text.push_str("\r\n");
        }
        text.push_str("Lib\\site-packages\r\n");
        std::fs::write(&pth, text).map_err(|e| format!("write {PY_PTH}: {e}"))?;
    }
    let staging = dl.join("vs-portable");
    let _ = std::fs::remove_dir_all(&staging);
    extract(&vs_zip, &staging)?;
    let wheel = std::fs::read_dir(staging.join("wheel"))
        .map_err(|_| "VapourSynth wheel not found in portable package".to_string())?
        .flatten()
        .map(|e| e.path())
        .find(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("whl")))
        .ok_or("VapourSynth wheel not found in portable package")?;
    // A wheel is a zip laid out for site-packages: installing = extracting.
    extract(&wheel, &vs.join("Lib").join("site-packages"))?;
    let _ = std::fs::remove_dir_all(&dl);
    if !runtime_ready(r) {
        return Err("VapourSynth runtime is incomplete after install".into());
    }
    Ok(())
}

async fn install_model(app: &tauri::AppHandle, r: &Path, c: &reqwest::Client, id: &str) -> Result<(), String> {
    let m = model_entry(id);
    let d = rife_dir(r).join("models").join(m.2);
    for f in ["flownet.param", "flownet.bin"] {
        let dest = d.join(f);
        if dest.is_file() {
            continue;
        }
        let url = format!("{}/{}/{}", RIFE_MODELS_BASE, m.2, f);
        download(app, c, &url, &dest, &format!("RIFE {}", m.0)).await?;
    }
    Ok(())
}

async fn install_shaders(app: &tauri::AppHandle, r: &Path, c: &reqwest::Client) -> Result<(), String> {
    for (_, url, file, _) in SHADERS {
        let dest = shader_dir(r).join(file);
        if dest.is_file() {
            continue;
        }
        download(app, c, url, &dest, "Shaders").await?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoostStatus {
    supported: bool,
    runtime: bool,
    rife: bool,
    models: Vec<String>,
    shaders: bool,
    primed: Option<bool>,
    prime_error: Option<String>,
}

#[tauri::command]
pub fn boost_status() -> BoostStatus {
    let Some(r) = root() else {
        return BoostStatus {
            supported: false,
            runtime: false,
            rife: false,
            models: vec![],
            shaders: false,
            primed: None,
            prime_error: None,
        };
    };
    let (primed, prime_error) = match PRIMED.lock().ok().and_then(|g| g.clone()) {
        Some(Ok(())) => (Some(true), None),
        Some(Err(e)) => (Some(false), Some(e)),
        None => (None, None),
    };
    BoostStatus {
        supported: cfg!(windows),
        runtime: runtime_ready(&r),
        rife: rife_ready(&r),
        models: MODELS.iter().filter(|m| model_ready(&r, m.0)).map(|m| m.0.to_string()).collect(),
        shaders: SHADERS.iter().all(|s| shader_dir(&r).join(s.2).is_file()),
        primed,
        prime_error,
    }
}

/// Download whatever is missing. `framegen` pulls VapourSynth + RIFE + model,
/// shaders are always fetched (a few hundred KB).
#[tauri::command]
pub async fn boost_install(app: tauri::AppHandle, framegen: bool, model: String) -> Result<BoostStatus, String> {
    let _g = INSTALL_LOCK.lock().await;
    let r = root().ok_or("LOCALAPPDATA is not set")?;
    let c = client()?;
    install_shaders(&app, &r, &c).await?;
    if framegen {
        if !runtime_ready(&r) {
            install_runtime(&app, &r, &c).await?;
        }
        place_plugin(&r)?;
        if !rife_ready(&r) {
            download(&app, &c, RIFE_DLL_URL, &rife_dir(&r).join("librife.dll"), "RIFE").await?;
        }
        install_model(&app, &r, &c, &model).await?;
        let already = matches!(PRIMED.lock().ok().and_then(|g| g.clone()), Some(Ok(())));
        if !already {
            prime_env();
        }
    }
    Ok(boost_status())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FrameGenOpts {
    model: String,
    /// Output frames per source frame, as a fraction (60 out of 24 = 5/2).
    num: u32,
    den: u32,
    /// 25..100; below 75 RIFE runs its flow at half resolution (uhd mode).
    flow_scale: u32,
    scene_detect: bool,
    /// -1 = choose the card (see gpu::pick).
    gpu_id: i32,
    gpu_threads: u32,
    /// Largest height of the new frames (0 = source size). They are scaled back
    /// up in the script; the video's own frames never go through it.
    max_height: u32,
}

impl Default for FrameGenOpts {
    fn default() -> Self {
        Self {
            model: "4.6".into(),
            num: 2,
            den: 1,
            flow_scale: 100,
            scene_detect: true,
            gpu_id: -1,
            gpu_threads: 3,
            max_height: 0,
        }
    }
}

const VPY: &str = include_str!("boost/framegen.vpy");

/// The playback script with everything filled in but rate, threads and size.
fn chain(r: &Path, model: &str, flow_scale: u32, scene_detect: bool, gpu_id: i32) -> String {
    VPY.replace("__RIFE__", &rife_dir(r).join("librife.dll").to_string_lossy())
        .replace("__SC__", if scene_detect { "True" } else { "False" })
        .replace("__UHD__", if flow_scale < 75 { "True" } else { "False" })
        .replace("__MODEL__", &model_entry(model).1.to_string())
        .replace("__GPU__", &gpu_id.to_string())
}

/// Write the frame-generation script and return its path for `vf=vapoursynth`.
#[tauri::command]
pub async fn boost_framegen_script(opts: FrameGenOpts) -> Result<String, String> {
    // Asking for the cards can take a while; the window must not wait for it.
    tokio::task::spawn_blocking(move || framegen_script(opts)).await.map_err(|e| e.to_string())?
}

fn framegen_script(opts: FrameGenOpts) -> Result<String, String> {
    let r = root().ok_or("LOCALAPPDATA is not set")?;
    if !runtime_ready(&r) || !rife_ready(&r) || !model_ready(&r, &opts.model) {
        return Err("Frame generation is not installed yet".into());
    }
    place_plugin(&r)?;
    let primed = || PRIMED.lock().ok().and_then(|g| g.clone());
    if !matches!(primed(), Some(Ok(()))) && !prime_env() {
        return Err(primed().and_then(|r| r.err()).unwrap_or_else(|| "VapourSynth could not be loaded".into()));
    }
    let script = chain(&r, &opts.model, opts.flow_scale, opts.scene_detect, resolve_gpu(&r, opts.gpu_id).0)
        .replace("__NUM__", &opts.num.clamp(1, 1000).to_string())
        .replace("__DEN__", &opts.den.clamp(1, 100).to_string())
        .replace("__THREADS__", &opts.gpu_threads.clamp(1, 6).to_string())
        .replace("__MAXH__", &max_height(opts.max_height).to_string());
    let dir = r.join("scripts");
    std::fs::create_dir_all(&dir).map_err(|e| format!("create {}: {e}", dir.display()))?;
    // Unique name per setting so mpv reloads the filter when options change.
    let mut h: u64 = 1469598103934665603;
    for b in script.bytes() {
        h = (h ^ b as u64).wrapping_mul(1099511628211);
    }
    let path = dir.join(format!("framegen-{:016x}.vpy", h));
    if !path.is_file() {
        std::fs::write(&path, script).map_err(|e| format!("write script: {e}"))?;
    }
    Ok(path.to_string_lossy().into_owned())
}

// ---------------------------------------------------------------------------
// GPU calibration: how many frames per second RIFE generates on this PC, in
// the same script playback uses. Measured once per model, card and driver and
// cached in calib.json; the player plans size and output rate with it.
// ---------------------------------------------------------------------------

const CALIB_PY: &str = include_str!("boost/calibrate.py");
const CALIB_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(120);

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Calib {
    /// Generated frames per second at 1280x720 and 1920x1080.
    gen720: f64,
    gen1080: f64,
    /// 1080p out of a 4K 10 bit source.
    gen1080_uhd: f64,
    /// The fewest GPU threads that reach full speed (or the user's own number).
    threads: u32,
    /// Card and driver this was measured on.
    #[serde(default)]
    gpu: String,
}

/// Run one of our Python scripts with the bundled interpreter.
fn run_python(r: &Path, name: &str, code: &str) -> Result<(String, String), String> {
    let dir = r.join("scripts");
    std::fs::create_dir_all(&dir).map_err(|e| format!("create {}: {e}", dir.display()))?;
    let py = dir.join(name);
    // A driver that hangs must not leave Python behind when Harbor is closed
    // before the watchdog below stops it. One that hangs only while Windows takes
    // the process apart must not cost the answer: with everything printed, the
    // process ends itself at once.
    let limit = CALIB_TIMEOUT.as_secs() + 10;
    let code = format!(
        "import atexit, faulthandler, os, sys\n\
         atexit.register(lambda: (sys.stdout.flush(), sys.stderr.flush(), os.kill(os.getpid(), 15)))\n\
         faulthandler.dump_traceback_later({limit}, exit=True)\n{code}"
    );
    std::fs::write(&py, code).map_err(|e| format!("write {name}: {e}"))?;
    let mut cmd = std::process::Command::new(vs_dir(r).join("python.exe"));
    cmd.arg(&py)
        .current_dir(&dir)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let child = cmd.spawn().map_err(|e| format!("{name}: {e}"))?;
    let id = std::sync::Arc::new(Mutex::new(Some(child)));
    let (out, err) = {
        let mut g = id.lock().map_err(|e| e.to_string())?;
        let c = g.as_mut().ok_or("no process")?;
        (c.stdout.take(), c.stderr.take())
    };
    // A graphics driver can hang: never wait for it forever.
    let watched = id.clone();
    let (done, waiting) = std::sync::mpsc::channel::<()>();
    let watchdog = std::thread::spawn(move || {
        if waiting.recv_timeout(CALIB_TIMEOUT).is_err() {
            if let Some(c) = watched.lock().ok().as_mut().and_then(|g| g.as_mut()) {
                let _ = c.kill();
            }
            return true;
        }
        false
    });
    use std::io::Read;
    let errors = std::thread::spawn(move || {
        let mut b = Vec::new();
        let _ = err.map(|mut e| e.read_to_end(&mut b));
        String::from_utf8_lossy(&b).into_owned()
    });
    let mut b = Vec::new();
    let _ = out.map(|mut o| o.read_to_end(&mut b));
    let stderr = errors.join().unwrap_or_default();
    let _ = done.send(());
    if watchdog.join().unwrap_or(false) {
        return Err(format!("{name}: no answer from the graphics driver"));
    }
    if let Some(mut c) = id.lock().ok().and_then(|mut g| g.take()) {
        let _ = c.wait();
    }
    Ok((String::from_utf8_lossy(&b).into_owned(), stderr))
}

/// What went wrong, out of a Python traceback.
fn last_error(stderr: &str) -> String {
    stderr.lines().rev().map(str::trim).find(|l| !l.is_empty()).unwrap_or("no output").to_string()
}

type Cache = serde_json::Map<String, serde_json::Value>;

fn calib_cache(r: &Path) -> Cache {
    std::fs::read_to_string(r.join("calib.json"))
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}

fn remember(r: &Path, key: String, value: serde_json::Value) {
    let mut cache = calib_cache(r);
    // Earlier speeds counted untouched frames too, or are the old plugin's.
    cache.retain(|k, _| k.starts_with(CALIB));
    cache.insert(key, value);
    let text = serde_json::to_string_pretty(&serde_json::Value::Object(cache)).unwrap_or_default();
    let _ = std::fs::write(r.join("calib.json"), text);
}

/// The card frame generation runs on: (number for ncnn, the card). A PC with
/// one card needs no question; with more, ncnn is asked once for its order.
fn resolve_gpu(r: &Path, requested: i32) -> (i32, Option<gpu::Adapter>) {
    /// The cards present when ncnn was asked, and its numbers for them.
    type Order = (String, Vec<(i32, String)>);
    static CHOSEN: Mutex<Option<Order>> = Mutex::new(None);
    let (cards, _) = gpu::adapters();
    if cards.len() <= 1 {
        return (requested.clamp(-1, 16), cards.into_iter().next());
    }
    let signature = cards.iter().map(|c| format!("{} {}", c.name, c.driver)).collect::<Vec<_>>().join("|");
    let mut known = CHOSEN.lock().ok().and_then(|g| g.clone()).filter(|k| k.0 == signature).map(|k| k.1);
    if known.is_none() {
        let code = format!(
            "import vapoursynth as vs\nvs.core.std.LoadPlugin(r\"{}\")\nc = vs.core.std.BlankClip(width=64, height=64, format=vs.RGBS, length=2)\nvs.core.rife.RIFE(c, model=23, list_gpu=True)\n",
            rife_dir(r).join("librife.dll").display()
        );
        let asked = run_python(r, "devices.py", &code).map(|(_, e)| gpu::parse_ncnn_devices(&e));
        // No answer from the driver is remembered too: each try takes minutes.
        let keep = asked.as_ref().map_or(true, |d| !d.is_empty());
        let devices = asked.unwrap_or_default();
        if let Some(mut g) = keep.then(|| CHOSEN.lock().ok()).flatten() {
            *g = Some((signature, devices.clone()));
        }
        known = Some(devices);
    }
    let devices = known.unwrap_or_default();
    if requested >= 0 {
        let name = devices.iter().find(|d| d.0 == requested).map(|d| d.1.clone());
        return (requested, name.and_then(|n| cards.into_iter().find(|c| c.name.eq_ignore_ascii_case(&n))));
    }
    match gpu::pick(&devices, &cards) {
        Some((id, card)) => (id, Some(card)),
        None => (-1, None),
    }
}

fn gpu_label(card: Option<&gpu::Adapter>) -> String {
    let power = if gpu::on_battery() { " on battery" } else { "" };
    card.map(|c| format!("{} {}{power}", c.name, c.driver)).unwrap_or_default()
}

/// Goes up when the plugin or the way of measuring changes.
const CALIB: &str = "v4|";

/// Measured again whenever the card, its driver or its power source changes.
fn calib_key(model: &str, flow_scale: u32, threads: u32, gpu_id: i32, gpu: &str) -> String {
    format!("{CALIB}{model}|{}|{threads}|{gpu_id}|{gpu}", if flow_scale < 75 { "half" } else { "full" })
}

fn cached(r: &Path, key: &str) -> Option<Calib> {
    calib_cache(r).get(key).and_then(|v| serde_json::from_value::<Calib>(v.clone()).ok())
}

/// Cached RIFE speed, or null when it still has to be measured.
#[tauri::command]
pub async fn boost_calibration_cached(model: String, gpu_id: i32, threads: u32, flow_scale: u32) -> Option<Calib> {
    tokio::task::spawn_blocking(move || {
        let r = root()?;
        if !runtime_ready(&r) || !rife_ready(&r) {
            return None;
        }
        place_plugin(&r).ok()?;
        let (id, card) = resolve_gpu(&r, gpu_id);
        cached(&r, &calib_key(&model, flow_scale, threads, id, &gpu_label(card.as_ref())))
    })
    .await
    .ok()
    .flatten()
}

/// RIFE's speed for this model and card, measured first when needed (~10 s).
/// `threads` 0 also finds the best number of GPU threads.
#[tauri::command]
pub async fn boost_calibrate(model: String, gpu_id: i32, threads: u32, flow_scale: u32, force: bool) -> Result<Calib, String> {
    let r = root().ok_or("LOCALAPPDATA is not set")?;
    if !runtime_ready(&r) || !rife_ready(&r) || !model_ready(&r, &model) {
        return Err("Frame generation is not installed yet".into());
    }
    let _g = INSTALL_LOCK.lock().await;
    tokio::task::spawn_blocking(move || {
        place_plugin(&r)?;
        let (id, card) = resolve_gpu(&r, gpu_id);
        let label = gpu_label(card.as_ref());
        let key = calib_key(&model, flow_scale, threads, id, &label);
        if let Some(c) = (!force).then(|| cached(&r, &key)).flatten() {
            return Ok(c);
        }
        let template = r.join("scripts").join("calibrate-chain.vpy");
        std::fs::create_dir_all(r.join("scripts")).map_err(|e| e.to_string())?;
        std::fs::write(&template, chain(&r, &model, flow_scale, true, id)).map_err(|e| format!("write script: {e}"))?;
        let code = CALIB_PY
            .replace("__CHAIN__", &template.to_string_lossy())
            .replace("__THREADS__", &threads.min(6).to_string());
        let (out, err) = run_python(&r, "calibrate.py", &code)?;
        let line = out
            .lines()
            .find_map(|l| l.strip_prefix("RESULT "))
            .ok_or_else(|| format!("calibration failed: {}", last_error(&err)))?;
        let mut v: serde_json::Value = serde_json::from_str(line).map_err(|e| format!("calibration: {e}"))?;
        v["gpu"] = label.into();
        let c: Calib = serde_json::from_value(v.clone()).map_err(|e| format!("calibration: {e}"))?;
        if c.gen1080 <= 0.0 || c.gen720 <= 0.0 {
            return Err("calibration returned no result".into());
        }
        remember(&r, key, v);
        Ok(c)
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------------------
// What the player reads while Boost runs
// ---------------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoostSystem {
    windows: String,
    cpu: String,
    ram_mb: u64,
    hags: &'static str,
    gpus: Vec<gpu::Adapter>,
    screens: Vec<gpu::Screen>,
}

/// This PC, for the header of boost-log.txt.
#[tauri::command]
pub async fn boost_system() -> Option<BoostSystem> {
    tokio::task::spawn_blocking(|| {
        let (gpus, screens) = gpu::adapters();
        let ram_mb = crate::proc_mem::harbor_process_memory().total_phys / 1_048_576;
        BoostSystem { windows: gpu::windows_version(), cpu: gpu::cpu(), ram_mb, hags: gpu::hags(), gpus, screens }
    })
    .await
    .ok()
}

/// The screen the player window is on now.
#[tauri::command]
pub fn boost_screen(window: tauri::WebviewWindow) -> Option<gpu::Screen> {
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().ok()?;
        gpu::screen_of(windows::Win32::Foundation::HWND(hwnd.0 as _))
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        None
    }
}

#[derive(Serialize)]
pub struct BoostSample {
    props: serde_json::Map<String, serde_json::Value>,
    #[serde(flatten)]
    load: gpu::Load,
}

/// One reading while playing: mpv properties (missing ones are left out) and
/// the load of the card frame generation runs on.
#[tauri::command]
pub async fn boost_sample(app: tauri::AppHandle, names: Vec<String>, gpu_id: i32) -> BoostSample {
    use tauri::Manager;
    let mut props = serde_json::Map::new();
    for name in names {
        if let Ok(v) = crate::mpv::mpv_get_property(app.state::<crate::mpv::MpvState>(), name.clone()).await {
            props.insert(name, v);
        }
    }
    let load = tokio::task::spawn_blocking(move || {
        static CARD: Mutex<Option<(i32, Option<String>)>> = Mutex::new(None);
        let known = CARD.lock().ok().and_then(|g| g.clone()).filter(|c| c.0 == gpu_id);
        let luid = match known {
            Some((_, luid)) => luid,
            None => {
                let luid = root().and_then(|r| resolve_gpu(&r, gpu_id).1).map(|c| c.luid);
                if let Ok(mut g) = CARD.lock() {
                    *g = Some((gpu_id, luid.clone()));
                }
                luid
            }
        };
        let load = gpu::load(luid.as_deref());
        if load.gpu.is_none() {
            // Windows gives a card a new number after a driver reset: look it up again.
            if let Ok(mut g) = CARD.lock() {
                *g = None;
            }
        }
        load
    })
    .await
    .unwrap_or_default();
    BoostSample { props, load }
}

/// Boost is off: stop reading the graphics card.
#[tauri::command]
pub fn boost_sample_stop() {
    gpu::stop();
}

/// Only sensible caps reach the script: 0 (source size) or an even height. The
/// smallest plan for a 2.76:1 film has about 350 rows.
fn max_height(h: u32) -> u32 {
    if h == 0 {
        0
    } else {
        (h.clamp(240, 4320) / 2) * 2
    }
}

/// Return a shader path for `kind` (FSR | NIS | CAS) with sharpness 0..10 baked in.
#[tauri::command]
pub fn boost_shader(kind: String, sharpness: u32) -> Result<String, String> {
    let r = root().ok_or("LOCALAPPDATA is not set")?;
    let (k, _, file, define) = SHADERS
        .iter()
        .find(|s| s.0.eq_ignore_ascii_case(&kind))
        .ok_or_else(|| format!("unknown shader {kind}"))?;
    let src_path = shader_dir(&r).join(file);
    let src = std::fs::read_to_string(&src_path).map_err(|_| "Upscaling shaders are not installed yet".to_string())?;
    let s = sharpness.min(10) as f64 / 10.0;
    // FSR's RCAS: 0.0 = sharpest .. 2.0 = softest. NIS / CAS: 0.0 .. 1.0 = sharpest.
    let value = if *k == "FSR" { 2.0 * (1.0 - s) } else { s };
    let text = replace_define(&src, define, &format!("{:.2}", value));
    let out = shader_dir(&r).join("gen").join(format!("{}-s{}.glsl", k, sharpness.min(10)));
    if let Some(p) = out.parent() {
        std::fs::create_dir_all(p).map_err(|e| format!("create {}: {e}", p.display()))?;
    }
    std::fs::write(&out, text).map_err(|e| format!("write shader: {e}"))?;
    Ok(out.to_string_lossy().into_owned())
}

fn replace_define(src: &str, name: &str, value: &str) -> String {
    let key = format!("#define {name} ");
    src.lines()
        .map(|l| {
            let t = l.trim_start();
            if t.starts_with(&key) {
                let rest = &t[key.len()..];
                let comment = rest.find("//").map(|i| &rest[i..]).unwrap_or("");
                format!("{key}{value} {comment}").trim_end().to_string()
            } else {
                l.to_string()
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn define_replace() {
        let src = "x\n#define SHARPNESS 0.2 // amount\ny";
        assert_eq!(replace_define(src, "SHARPNESS", "1.00"), "x\n#define SHARPNESS 1.00 // amount\ny");
    }

    #[test]
    fn scripts_have_no_placeholders_left() {
        let r = Path::new("C:\\x");
        let c = chain(r, "4.26", 50, true, -1);
        for left in ["__RIFE__", "__SC__", "__UHD__", "__MODEL__", "__GPU__"] {
            assert!(!c.contains(left), "{left}");
        }
        assert!(c.contains("model=72") && c.contains("uhd = True"));
        let full = c.replace("__NUM__", "5").replace("__DEN__", "2").replace("__THREADS__", "2").replace("__MAXH__", "800");
        assert!(!full.contains("__"));
        for key in ["__NUM__", "__DEN__", "__THREADS__", "__MAXH__"] {
            assert!(c.contains(key), "{key}");
        }
        assert!(CALIB_PY.contains("__CHAIN__") && CALIB_PY.contains("__THREADS__"));
    }

    /// What tests/boost/run.py proves with real frames, kept here as text: that
    /// one needs a graphics driver and does not run with these.
    #[test]
    fn the_videos_own_frames_do_not_go_through_rife() {
        let code: Vec<&str> = VPY.lines().map(str::trim).filter(|l| !l.starts_with('#')).collect();
        let line = |start: &str| *code.iter().find(|l| l.starts_with(start)).unwrap_or_else(|| panic!("{start}"));
        assert!(line("own = ").starts_with("own = core.std.SelectEvery(clip,"), "straight from the source");
        assert!(line("both = ").contains("own") && line("both = ").contains("new"));
        assert!(line("new = core.resize").contains("format=orig.id") && line("new = core.resize").contains("width=clip.width, height=clip.height"));
        assert!(!code.iter().any(|l| l.starts_with("clip = ") && *l != "clip = video_in" && *l != "clip = clip[:most]"), "nothing touches the source");
        assert_eq!(code.iter().filter(|l| l.contains("set_output()")).count(), 2);
    }

    #[test]
    fn a_shipped_file_takes_the_place_of_another() {
        let dir = std::env::temp_dir().join(format!("harbor-boost-{}", std::process::id()));
        let (from, to) = (dir.join("new.dll"), dir.join("rife").join("librife.dll"));
        std::fs::create_dir_all(&dir).unwrap();
        for text in ["one", "two", "two"] {
            std::fs::write(&from, text).unwrap();
            replace_if_other(&from, &to).unwrap();
            assert_eq!(std::fs::read_to_string(&to).unwrap(), text);
            assert_eq!(std::fs::read_dir(to.parent().unwrap()).unwrap().count(), 1, "nothing half written stays");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_old_file_comes_back_when_the_new_one_cannot_take_its_place() {
        let dir = std::env::temp_dir().join(format!("harbor-back-{}", std::process::id()));
        let (from, to) = (dir.join("new.dll"), dir.join("rife").join("librife.dll"));
        let (aside, part) = (to.with_extension("old"), to.with_extension(format!("part{}", std::process::id())));
        std::fs::create_dir_all(to.parent().unwrap()).unwrap();
        std::fs::write(&from, "new").unwrap();
        std::fs::write(&to, "old").unwrap();
        // The new file is held by something: only the others can be renamed.
        let held = |a: &Path, b: &Path| if a == part { Err(std::io::Error::other("in use")) } else { std::fs::rename(a, b) };
        assert!(replace_with(&from, &to, held).is_err());
        assert_eq!(std::fs::read_to_string(&to).unwrap(), "old");
        assert!(!aside.exists() && !part.exists());

        // Harbor ended with the old file moved away, and now the disk takes nothing.
        std::fs::rename(&to, &aside).unwrap();
        std::fs::create_dir(&part).unwrap();
        assert!(replace_if_other(&from, &to).is_err());
        assert_eq!(std::fs::read_to_string(&to).unwrap(), "old");

        std::fs::remove_dir(&part).unwrap();
        replace_if_other(&from, &to).unwrap();
        assert_eq!(std::fs::read_to_string(&to).unwrap(), "new");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_runtime_is_ours_only_where_windows_needs_it() {
        let root = std::env::temp_dir().join(format!("harbor-runtime-{}", std::process::id()));
        let (ours, system, vs) = (root.join("boost"), root.join("System32"), root.join("vs"));
        let put = |dir: &Path, version: u32| {
            std::fs::create_dir_all(dir).unwrap();
            for f in CPP_RUNTIME {
                let bytes: Vec<u8> = [0xfeef_04bd, 0x0001_0000, version, 0].iter().flat_map(|w: &u32| w.to_le_bytes()).collect();
                std::fs::write(dir.join(f), bytes).unwrap();
            }
        };
        let version = |dir: &Path| CPP_RUNTIME.iter().map(|f| file_version(&dir.join(f)).map(|v| v[0])).collect::<Vec<_>>();
        put(&ours, 52);
        assert_eq!(place_runtime(&ours, &system, &vs), Ok(true), "Windows has none");
        assert_eq!(version(&vs), [Some(52); 3]);
        put(&system, 60);
        put(&vs, 44);
        assert_eq!(place_runtime(&ours, &system, &vs), Ok(false), "Windows has a newer one");
        assert_eq!(version(&vs), [Some(52); 3], "what an earlier version left follows");
        std::fs::remove_dir_all(&vs).unwrap();
        assert_eq!(place_runtime(&ours, &system, &vs), Ok(false));
        assert!(!vs.exists(), "nothing to do");
        put(&system, 44);
        assert_eq!(place_runtime(&ours, &system, &vs), Ok(true), "Windows has an older one");
        // A file in place of the folder: nothing can be written there.
        std::fs::remove_dir_all(&vs).unwrap();
        std::fs::write(&vs, "").unwrap();
        assert_eq!(place_runtime(&ours, &system, &vs), Ok(false), "Windows' older one is used");
        std::fs::remove_dir_all(&system).unwrap();
        assert!(place_runtime(&ours, &system, &vs).is_err());
        assert_eq!(place_runtime(&root.join("none"), &system, &vs), Ok(false), "an installer without them");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn files_are_put_in_place_from_two_sides() {
        let dir = std::env::temp_dir().join(format!("harbor-both-{}", std::process::id()));
        let (from, to) = (dir.join("new.dll"), dir.join("rife").join("librife.dll"));
        std::fs::create_dir_all(&dir).unwrap();
        let text = vec![7u8; 1 << 20];
        std::fs::write(&from, &text).unwrap();
        for _ in 0..20 {
            let _ = std::fs::remove_file(&to);
            std::thread::scope(|s| {
                for _ in 0..2 {
                    s.spawn(|| {
                        replace_if_other(&from, &to).unwrap();
                        assert!(std::fs::read(&to).unwrap() == text, "whole as soon as one is done");
                    });
                }
            });
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_version_of_a_program_file() {
        let file = std::env::temp_dir().join(format!("harbor-version-{}.dll", std::process::id()));
        let mut bytes = b"MZ something before it".to_vec();
        for word in [0xfeef_04bd_u32, 0x0001_0000, 14 << 16 | 52, 37029 << 16] {
            bytes.extend(word.to_le_bytes());
        }
        std::fs::write(&file, &bytes).unwrap();
        assert_eq!(file_version(&file), Some([14 << 16 | 52, 37029 << 16]));
        assert!(file_version(&file) > Some([14 << 16 | 44, 40000 << 16]) && file_version(&file) > None);
        bytes.truncate(bytes.len() - 6);
        std::fs::write(&file, &bytes).unwrap();
        assert_eq!(file_version(&file), None);
        std::fs::remove_file(&file).unwrap();
        assert_eq!(file_version(&file), None);
    }

    #[test]
    fn a_new_driver_is_measured_again() {
        let key = |driver: &str| calib_key("4.6", 100, 0, -1, &format!("RTX {driver}"));
        assert_ne!(key("32.0.15.6094"), key("32.0.15.7628"));
        assert_ne!(calib_key("4.6", 50, 0, -1, "a"), calib_key("4.6", 100, 0, -1, "a"));
    }

    #[test]
    fn max_height_is_sane() {
        assert_eq!(max_height(0), 0);
        assert_eq!(max_height(1440), 1440);
        assert_eq!(max_height(1081), 1080);
        assert_eq!(max_height(348), 348); // a 2.76:1 film at the 540p step
        assert_eq!(max_height(100), 240);
    }
}
