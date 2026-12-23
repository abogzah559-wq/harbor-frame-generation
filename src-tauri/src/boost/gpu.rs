//! What Boost needs to know about this PC: graphics cards, screens, driver,
//! and the card's real load while playing.
//!
//! Load comes from the "GPU Engine" performance counters, read inside this
//! process (the figure Task Manager shows: per engine, the busy share summed
//! over all processes; the busiest engine is the card's use). Counters are
//! opened by their English names, so any Windows language works.

use serde::Serialize;

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Adapter {
    pub name: String,
    /// Dedicated video memory in MB.
    pub vram_mb: u64,
    pub driver: String,
    /// `0x00000000_0x0000d1c7`, as performance counters spell it.
    pub luid: String,
    /// A screen is connected to this card.
    pub drives_display: bool,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Screen {
    pub id: String,
    pub width: u32,
    pub height: u32,
    pub hz: u32,
    pub hdr: bool,
    pub adapter: String,
    /// The PC runs on its battery, where graphics cards are held back.
    pub battery: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Load {
    /// Total use in percent.
    pub gpu: Option<f64>,
    /// Dedicated video memory in use, MB.
    pub vram_mb: Option<u64>,
}

/// Which engine and card an instance belongs to:
/// `pid_12_luid_0x0_0x1_phys_0_eng_3_engtype_3D` → (`0x0_0x1`, `luid_…`).
#[cfg(any(windows, test))]
fn engine_of(instance: &str) -> Option<(String, String)> {
    let i = instance.to_ascii_lowercase();
    let engine = &i[i.find("luid_")?..];
    let mut parts = engine["luid_".len()..].split('_');
    Some((format!("{}_{}", parts.next()?, parts.next()?), engine.to_string()))
}

/// Busiest engine, summed over processes, of one card (or of any card).
#[cfg(any(windows, test))]
pub fn busiest(readings: &[(String, f64)], luid: Option<&str>) -> Option<f64> {
    let mut engines: std::collections::HashMap<String, f64> = std::collections::HashMap::new();
    for (name, value) in readings {
        let Some((card, engine)) = engine_of(name) else { continue };
        if luid.is_some_and(|l| !l.eq_ignore_ascii_case(&card)) {
            continue;
        }
        *engines.entry(engine).or_default() += value;
    }
    engines.into_values().map(|v| v.min(100.0)).reduce(f64::max)
}

/// Graphics cards as ncnn numbers them, from what it prints when it starts:
/// `[0 NVIDIA GeForce RTX 4070 SUPER]  queueC=2[8] …`.
pub fn parse_ncnn_devices(stderr: &str) -> Vec<(i32, String)> {
    let mut out: Vec<(i32, String)> = Vec::new();
    for line in stderr.lines() {
        let Some(rest) = line.trim_start().strip_prefix('[') else { continue };
        let Some((head, _)) = rest.split_once("]  ") else { continue };
        let Some((index, name)) = head.split_once(' ') else { continue };
        let Ok(index) = index.parse::<i32>() else { continue };
        if !out.iter().any(|d| d.0 == index) {
            out.push((index, name.trim().to_string()));
        }
    }
    out
}

/// Graphics built into an AMD processor. They report the memory set aside for
/// them, up to several GB, so their size does not give them away. ("Radeon
/// 780M Graphics", "Radeon RX Vega 11 Graphics", but not "Radeon RX 480 Graphics".)
fn built_in(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    let model = n.split("rx ").nth(1).is_some_and(|m| m.starts_with(|c: char| c.is_ascii_digit()));
    n.contains("radeon") && n.contains("graphics") && !model
}

/// The card frame generation should run on: a dedicated one that is not far
/// smaller than the largest, among those the one the screen is connected to,
/// then the one with the most memory.
/// `None` leaves the choice to ncnn.
pub fn pick(devices: &[(i32, String)], adapters: &[Adapter]) -> Option<(i32, Adapter)> {
    let mut seen: std::collections::HashMap<&str, usize> = std::collections::HashMap::new();
    let most = adapters.iter().map(|a| a.vram_mb).max().unwrap_or(0);
    devices
        .iter()
        .filter_map(|(index, name)| {
            // Two identical cards: the first one ncnn lists is Windows' first.
            let nth = seen.entry(name.as_str()).or_default();
            let found = adapters.iter().filter(|a| a.name.eq_ignore_ascii_case(name)).nth(*nth);
            *nth += 1;
            found.map(|a| (*index, a.clone()))
        })
        .max_by_key(|(index, a)| (!built_in(&a.name) && a.vram_mb * 5 >= most * 2, a.drives_display, a.vram_mb, -*index))
}

#[cfg(windows)]
mod win {
    use super::{Adapter, Load, Screen};
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use windows::core::{w, Interface, PCWSTR};
    use windows::Win32::Graphics::Dxgi::Common::DXGI_COLOR_SPACE_RGB_FULL_G2084_NONE_P2020;
    use windows::Win32::Graphics::Dxgi::{
        CreateDXGIFactory1, IDXGIDevice, IDXGIFactory1, IDXGIOutput6, DXGI_ADAPTER_FLAG_SOFTWARE,
    };
    use windows::Win32::Graphics::Gdi::{
        EnumDisplaySettingsW, GetMonitorInfoW, MonitorFromWindow, DEVMODEW, ENUM_CURRENT_SETTINGS, MONITORINFO,
        MONITORINFOEXW, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW,
        PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA,
    };
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_DWORD, RRF_RT_REG_SZ};

    fn text(wide: &[u16]) -> String {
        let end = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
        String::from_utf16_lossy(&wide[..end]).trim().to_string()
    }

    pub fn adapters() -> (Vec<Adapter>, Vec<Screen>) {
        let (mut cards, mut screens) = (Vec::new(), Vec::new());
        unsafe {
            let Ok(factory) = CreateDXGIFactory1::<IDXGIFactory1>() else { return (cards, screens) };
            for i in 0.. {
                let Ok(adapter) = factory.EnumAdapters1(i) else { break };
                let Ok(desc) = adapter.GetDesc1() else { continue };
                if desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 != 0 {
                    continue;
                }
                let driver = adapter
                    .CheckInterfaceSupport(&IDXGIDevice::IID)
                    .map(|v| format!("{}.{}.{}.{}", (v >> 48) & 0xffff, (v >> 32) & 0xffff, (v >> 16) & 0xffff, v & 0xffff))
                    .unwrap_or_default();
                let mut card = Adapter {
                    name: text(&desc.Description),
                    vram_mb: desc.DedicatedVideoMemory as u64 / 1_048_576,
                    driver,
                    luid: format!("0x{:08x}_0x{:08x}", desc.AdapterLuid.HighPart as u32, desc.AdapterLuid.LowPart),
                    drives_display: false,
                };
                for k in 0.. {
                    let Ok(output) = adapter.EnumOutputs(k) else { break };
                    let Ok(o) = output.GetDesc() else { continue };
                    if !o.AttachedToDesktop.as_bool() {
                        continue;
                    }
                    card.drives_display = true;
                    let hdr = output
                        .cast::<IDXGIOutput6>()
                        .and_then(|x| x.GetDesc1())
                        .is_ok_and(|d| d.ColorSpace == DXGI_COLOR_SPACE_RGB_FULL_G2084_NONE_P2020);
                    if let Some(s) = screen(&o.DeviceName, hdr, &card.name) {
                        screens.push(s);
                    }
                }
                cards.push(card);
            }
        }
        (cards, screens)
    }

    fn screen(device: &[u16], hdr: bool, adapter: &str) -> Option<Screen> {
        let mut mode = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
        unsafe { EnumDisplaySettingsW(PCWSTR(device.as_ptr()), ENUM_CURRENT_SETTINGS, &mut mode) }.ok().ok()?;
        Some(Screen {
            id: text(device),
            width: mode.dmPelsWidth,
            height: mode.dmPelsHeight,
            hz: mode.dmDisplayFrequency,
            hdr,
            adapter: adapter.to_string(),
            battery: on_battery(),
        })
    }

    /// The screen a window is on.
    pub fn screen_of(hwnd: windows::Win32::Foundation::HWND) -> Option<Screen> {
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        unsafe {
            let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            GetMonitorInfoW(monitor, &mut info as *mut MONITORINFOEXW as *mut MONITORINFO).ok().ok()?;
        }
        screen(&info.szDevice, false, "")
    }

    pub fn on_battery() -> bool {
        let mut s = SYSTEM_POWER_STATUS::default();
        unsafe { GetSystemPowerStatus(&mut s) }.is_ok() && s.ACLineStatus == 0
    }

    fn reg_dword(key: PCWSTR, value: PCWSTR) -> Option<u32> {
        let (mut v, mut size) = (0u32, 4u32);
        let r = unsafe {
            RegGetValueW(HKEY_LOCAL_MACHINE, key, value, RRF_RT_REG_DWORD, None, Some(&mut v as *mut u32 as *mut _), Some(&mut size))
        };
        r.is_ok().then_some(v)
    }

    fn reg_text(key: PCWSTR, value: PCWSTR) -> Option<String> {
        let mut buf = [0u16; 256];
        let mut size = std::mem::size_of_val(&buf) as u32;
        let r = unsafe {
            RegGetValueW(HKEY_LOCAL_MACHINE, key, value, RRF_RT_REG_SZ, None, Some(buf.as_mut_ptr() as *mut _), Some(&mut size))
        };
        r.is_ok().then(|| text(&buf))
    }

    pub fn windows_version() -> String {
        let key = w!("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion");
        let build = reg_text(key, w!("CurrentBuildNumber")).unwrap_or_default();
        let name = if build.parse::<u32>().unwrap_or(0) >= 22000 { "Windows 11" } else { "Windows 10" };
        format!(
            "{name} {} build {build}.{}",
            reg_text(key, w!("DisplayVersion")).unwrap_or_default(),
            reg_dword(key, w!("UBR")).unwrap_or(0)
        )
    }

    pub fn cpu() -> String {
        reg_text(w!("HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0"), w!("ProcessorNameString")).unwrap_or_default()
    }

    /// Hardware-accelerated GPU scheduling: 2 = on, 1 = off, none = default.
    pub fn hags() -> &'static str {
        match reg_dword(w!("SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers"), w!("HwSchMode")) {
            Some(2) => "on",
            Some(_) => "off",
            None => "default",
        }
    }

    struct Counters {
        query: PDH_HQUERY,
        engines: PDH_HCOUNTER,
        memory: Option<PDH_HCOUNTER>,
        /// The first reading of a rate counter has nothing to compare with.
        collected: u32,
        last: Option<(Instant, Load)>,
    }
    // PDH handles may be used from any thread, one at a time (the mutex).
    unsafe impl Send for Counters {}

    impl Drop for Counters {
        fn drop(&mut self) {
            unsafe { PdhCloseQuery(self.query) };
        }
    }

    enum State {
        Closed,
        Open(Counters),
        Unavailable,
    }
    static COUNTERS: Mutex<State> = Mutex::new(State::Closed);

    fn open() -> Option<Counters> {
        unsafe {
            let mut query = PDH_HQUERY::default();
            if PdhOpenQueryW(PCWSTR::null(), 0, &mut query) != 0 {
                return None;
            }
            let mut c = Counters { query, engines: PDH_HCOUNTER::default(), memory: None, collected: 0, last: None };
            if PdhAddEnglishCounterW(query, w!("\\GPU Engine(*)\\Utilization Percentage"), 0, &mut c.engines) != 0 {
                return None;
            }
            let mut memory = PDH_HCOUNTER::default();
            if PdhAddEnglishCounterW(query, w!("\\GPU Adapter Memory(*)\\Dedicated Usage"), 0, &mut memory) == 0 {
                c.memory = Some(memory);
            }
            Some(c)
        }
    }

    fn read(counter: PDH_HCOUNTER) -> Vec<(String, f64)> {
        let (mut bytes, mut count) = (0u32, 0u32);
        unsafe {
            if PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut bytes, &mut count, None) != PDH_MORE_DATA {
                return Vec::new();
            }
            // Items come first, the names they point to after them.
            let size = std::mem::size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>();
            let mut buf = vec![PDH_FMT_COUNTERVALUE_ITEM_W::default(); bytes as usize / size + 1];
            if PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut bytes, &mut count, Some(buf.as_mut_ptr())) != 0 {
                return Vec::new();
            }
            buf[..count as usize]
                .iter()
                .filter(|i| i.FmtValue.CStatus <= 1)
                .filter_map(|i| Some((i.szName.to_string().ok()?, i.FmtValue.Anonymous.doubleValue)))
                .collect()
        }
    }

    pub fn load(luid: Option<&str>) -> Load {
        let Ok(mut state) = COUNTERS.lock() else { return Load::default() };
        if matches!(*state, State::Closed) {
            *state = open().map_or(State::Unavailable, State::Open);
        }
        let State::Open(c) = &mut *state else { return Load::default() };
        if let Some((at, load)) = c.last {
            if at.elapsed() < Duration::from_millis(500) {
                return load;
            }
        }
        if unsafe { PdhCollectQueryData(c.query) } != 0 {
            return Load::default();
        }
        c.collected += 1;
        let mut load = Load::default();
        if c.collected > 1 {
            load.gpu = super::busiest(&read(c.engines), luid);
        }
        if let Some(memory) = c.memory {
            let used = read(memory);
            let of = |card: &str| used.iter().filter(|(n, _)| n.to_ascii_lowercase().contains(card)).map(|(_, v)| v).sum::<f64>();
            let bytes = luid.map_or_else(|| used.iter().map(|(_, v)| *v).fold(0.0, f64::max), of);
            load.vram_mb = Some((bytes / 1_048_576.0) as u64);
        }
        c.last = Some((Instant::now(), load));
        load
    }

    /// Stop reading: nothing is measured while Boost is off.
    pub fn stop() {
        if let Ok(mut state) = COUNTERS.lock() {
            if matches!(*state, State::Open(_)) {
                *state = State::Closed;
            }
        }
    }
}

#[cfg(windows)]
pub use win::{adapters, cpu, hags, load, on_battery, screen_of, stop, windows_version};

#[cfg(not(windows))]
mod other {
    use super::{Adapter, Load, Screen};
    pub fn adapters() -> (Vec<Adapter>, Vec<Screen>) {
        (Vec::new(), Vec::new())
    }
    pub fn on_battery() -> bool {
        false
    }
    pub fn windows_version() -> String {
        std::env::consts::OS.to_string()
    }
    pub fn cpu() -> String {
        String::new()
    }
    pub fn hags() -> &'static str {
        "default"
    }
    pub fn load(_: Option<&str>) -> Load {
        Load::default()
    }
    pub fn stop() {}
}
#[cfg(not(windows))]
pub use other::*;

#[cfg(test)]
mod tests {
    use super::*;

    fn card(name: &str, vram_mb: u64, drives_display: bool) -> Adapter {
        Adapter { name: name.into(), vram_mb, drives_display, ..Default::default() }
    }

    #[test]
    fn load_is_the_busiest_engine_of_the_card() {
        let r: Vec<(String, f64)> = [
            ("pid_10_luid_0x00000000_0x0000D1C7_phys_0_eng_0_engtype_3D", 30.0),
            ("pid_11_luid_0x00000000_0x0000D1C7_phys_0_eng_0_engtype_3D", 25.0),
            ("pid_11_luid_0x00000000_0x0000D1C7_phys_0_eng_2_engtype_Compute_0", 40.0),
            ("pid_12_luid_0x00000000_0x00001111_phys_0_eng_5_engtype_VideoDecode", 80.0),
            ("_Total", 99.0),
        ]
        .map(|(n, v)| (n.to_string(), v))
        .to_vec();
        assert_eq!(busiest(&r, None), Some(80.0));
        assert_eq!(busiest(&r, Some("0x00000000_0x0000d1c7")), Some(55.0));
        assert_eq!(busiest(&[], None), None);
    }

    #[test]
    fn picks_the_dedicated_card_behind_the_screen() {
        let log = "[0 Intel(R) UHD Graphics 770]  queueC=0[1]  queueG=0[1]\n\
                   [0 Intel(R) UHD Graphics 770]  bugsbn1=0\n\
                   [1 NVIDIA GeForce RTX 4060 Ti]  queueC=2[8]  queueG=0[16]\n\
                   [2 NVIDIA GeForce RTX 4080]  queueC=2[8]  queueG=0[16]\nWarning: x\n";
        let devices = parse_ncnn_devices(log);
        assert_eq!(devices.len(), 3);
        let cards = [
            card("Intel(R) UHD Graphics 770", 128, true),
            card("NVIDIA GeForce RTX 4060 Ti", 8000, true),
            card("NVIDIA GeForce RTX 4080", 16000, false),
        ];
        assert_eq!(pick(&devices, &cards).unwrap().0, 1);
        // Laptop: the screen hangs on the integrated GPU, the work goes to the other.
        assert_eq!(pick(&devices[..2], &[cards[0].clone(), card("NVIDIA GeForce RTX 4060 Ti", 8000, false)]).unwrap().0, 1);
        // The same with memory set aside for the integrated GPU in the BIOS.
        let devices = parse_ncnn_devices("[0 AMD Radeon 780M Graphics]  q\n[1 NVIDIA GeForce RTX 4070 Laptop GPU]  q\n");
        for reserved in [512, 2048, 4096, 8192] {
            let cards = [
                card("AMD Radeon 780M Graphics", reserved, true),
                card("NVIDIA GeForce RTX 4070 Laptop GPU", 7957, false),
            ];
            assert_eq!(pick(&devices, &cards).unwrap().0, 1, "{reserved} MB");
        }
        assert!(built_in("AMD Radeon RX Vega 11 Graphics") && !built_in("Radeon (TM) RX 480 Graphics"));
        assert!(pick(&devices, &[]).is_none());
        assert!(parse_ncnn_devices("nothing here\n[x y]").is_empty());
    }
}
