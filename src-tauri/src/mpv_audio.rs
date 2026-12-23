//! Keeps sound coming out of mpv.
//!
//! When mpv cannot open the chosen output device, or cannot build the audio
//! filter chain, it deselects the audio track and carries on without sound.
//! `ao-reload` does nothing in that state: the track has to be selected again
//! once the cause is out of the way. `AudioWatch` runs inside the mpv event
//! loop, notices the silence, removes one possible cause at a time and brings
//! the track back.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use libmpv2::events::{Event, EventContext, PropertyData};
use libmpv2::mpv_node::MpvNode;
use libmpv2::{Format, Mpv};
use serde::Serialize;
use serde_json::{json, Value};

/// How long after playback starts the sound must be there.
const START_GRACE: Duration = Duration::from_secs(2);
/// Delay between an error line in the log and acting on it.
const AFTER_ERROR: Duration = Duration::from_millis(150);
/// How long one attempt may take to bring the output up.
const AFTER_STEP: Duration = Duration::from_millis(1500);
/// Later attempts, for an output that is only gone for a moment (a Bluetooth
/// headset or a screen waking up).
const RETRY_DELAYS: &[Duration] = &[
    Duration::from_secs(2),
    Duration::from_secs(5),
    Duration::from_secs(10),
    Duration::from_secs(30),
];
/// After those, for as long as the file plays without its sound.
const SLOW_RETRY: Duration = Duration::from_secs(60);
/// One device coming or going changes the list several times in a row.
const AFTER_DEVICE_CHANGE: Duration = Duration::from_millis(500);
const DEVICE_LIST: &str = "audio-device-list";

fn retry_delay(retries: usize) -> Duration {
    RETRY_DELAYS.get(retries).copied().unwrap_or(SLOW_RETRY)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Cause {
    Device,
    Filters,
    Decoder,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Step {
    /// Select the track again with the settings as they are.
    Retry,
    LeaveExclusive,
    DefaultDevice,
    AnyDriver,
    ClearFilters,
}

impl Step {
    fn name(self) -> &'static str {
        match self {
            Step::Retry => "retry",
            Step::LeaveExclusive => "leave-exclusive",
            Step::DefaultDevice => "default-device",
            Step::AnyDriver => "any-driver",
            Step::ClearFilters => "clear-filters",
        }
    }
}

/// The audio settings that can be the reason for silence.
#[derive(Clone, Copy, Debug, Default)]
struct Setup {
    device: bool,
    exclusive: bool,
    driver: bool,
    filters: bool,
}

/// What can still be tried, most likely cause first.
fn steps_for(cause: Option<Cause>, setup: Setup) -> Vec<Step> {
    let mut steps = Vec::new();
    if cause == Some(Cause::Filters) && setup.filters {
        steps.push(Step::ClearFilters);
    }
    // An exclusive stream fails while another program holds the device, so the
    // chosen device gets a second chance in shared mode before it is given up.
    if setup.exclusive {
        steps.push(Step::LeaveExclusive);
    }
    if setup.device {
        steps.push(Step::DefaultDevice);
    }
    if setup.driver {
        steps.push(Step::AnyDriver);
    }
    if setup.filters && !steps.contains(&Step::ClearFilters) {
        steps.push(Step::ClearFilters);
    }
    steps
}

fn cause_of(prefix: &str, level: &str, text: &str) -> Option<Cause> {
    if level != "error" && level != "fatal" {
        return None;
    }
    match prefix {
        "cplayer" if text.contains("Audio filter initialized failed") => Some(Cause::Filters),
        "cplayer"
            if text.contains("initialize audio device")
                || text.contains("Error reinitializing audio") =>
        {
            Some(Cause::Device)
        }
        "af" if text.contains("Cannot convert") => Some(Cause::Filters),
        "ad" if text.contains("Failed to initialize a decoder") => Some(Cause::Decoder),
        _ => None,
    }
}

/// Log lines worth passing on to the interface: every warning and error, plus
/// what the audio output says about the device it opened. The rest of mpv's
/// verbose output stays here; it carries stream URLs.
pub fn forward_log(prefix: &str, level: &str, text: &str) -> bool {
    match level {
        "fatal" | "error" | "warn" => true,
        "info" | "v" => {
            prefix == "ao"
                || prefix.starts_with("ao/")
                || (prefix == "cplayer" && text.starts_with("AO:"))
        }
        _ => false,
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct Track {
    id: String,
    default: bool,
}

/// The track to bring back: the one last asked for, else the one that was
/// playing, else what mpv would have picked.
fn track_to_restore(tracks: &[Track], wanted: Option<&str>, last: Option<&str>) -> Option<String> {
    let by_id = |id: Option<&str>| tracks.iter().find(|t| id == Some(t.id.as_str()));
    by_id(wanted)
        .or_else(|| by_id(last))
        .or_else(|| tracks.iter().find(|t| t.default))
        .or_else(|| tracks.first())
        .map(|t| t.id.clone())
}

/// What the interface asked for. mpv forgets the wanted track when it fails to
/// play it, so it is kept here.
#[derive(Default)]
pub struct AudioRequests {
    track: Mutex<Option<String>>,
    device_changes: AtomicU64,
    watch_devices: AtomicBool,
}

impl AudioRequests {
    /// The interface waits for its device to come back: from now on it is told
    /// when devices come or go.
    pub fn watch_devices(&self) {
        self.watch_devices.store(true, Ordering::Relaxed);
    }

    /// Call before a property set by the interface reaches mpv.
    pub fn note(&self, mpv: &Mpv, name: &str, value: &str) {
        match name {
            "aid" => {
                if let Ok(mut track) = self.track.lock() {
                    *track = Some(value.to_string());
                }
            }
            "audio-device" if text_property(mpv, "audio-device").as_deref() != Some(value) => {
                self.device_changes.fetch_add(1, Ordering::Relaxed);
            }
            _ => {}
        }
    }
}

enum Output {
    Playing,
    /// A track is selected, its first samples are still on the way.
    Waiting,
    /// Nothing to play: no audio track, or audio is turned off on purpose.
    Off,
    /// mpv dropped the track.
    Lost,
}

fn text_property(mpv: &Mpv, name: &str) -> Option<String> {
    mpv.get_property::<String>(name).ok().filter(|s| !s.is_empty())
}

fn audio_tracks(mpv: &Mpv) -> Vec<Track> {
    let Ok(node) = mpv.get_property::<MpvNode>("track-list") else {
        return Vec::new();
    };
    let mut tracks = Vec::new();
    for item in node.array().into_iter().flatten() {
        let Some(map) = item.map() else { continue };
        let (mut audio, mut id, mut default) = (false, None, false);
        for (key, value) in map {
            match key.as_str() {
                "type" => audio = value.str() == Some("audio"),
                "id" => id = value.i64(),
                "default" => default = value.bool().unwrap_or(false),
                _ => {}
            }
        }
        if let (true, Some(id)) = (audio, id) {
            tracks.push(Track { id: id.to_string(), default });
        }
    }
    tracks
}

fn output_state(mpv: &Mpv, tracks: &[Track]) -> Output {
    if text_property(mpv, "current-ao").is_some() {
        return Output::Playing;
    }
    if tracks.is_empty() || text_property(mpv, "options/aid").as_deref() == Some("no") {
        return Output::Off;
    }
    match text_property(mpv, "aid").as_deref() {
        None | Some("no") | Some("auto") => Output::Lost,
        Some(_) => Output::Waiting,
    }
}

fn current_setup(mpv: &Mpv) -> Setup {
    Setup {
        device: text_property(mpv, "audio-device").is_some_and(|d| d != "auto"),
        exclusive: text_property(mpv, "audio-exclusive").as_deref() == Some("yes"),
        driver: text_property(mpv, "ao").is_some(),
        filters: text_property(mpv, "af").is_some(),
    }
}

/// Whether the system's own per-program mixer silences this program. Both
/// properties only exist while the output is open.
fn mixer_silent(mpv: &Mpv) -> bool {
    text_property(mpv, "ao-mute").as_deref() == Some("yes")
        || text_property(mpv, "ao-volume")
            .and_then(|v| v.parse::<f64>().ok())
            .is_some_and(|v| v < 1.0)
}

/// Whether mpv reports devices that come and go. It is only asked to once the
/// sound is gone or the chosen device is, as it has to list all devices for it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum DeviceListWatch {
    #[default]
    Off,
    /// The next report is the list as it stands, not a change.
    Starting,
    On,
}

#[derive(Default)]
pub struct AudioWatch {
    due: Option<Instant>,
    cause: Option<Cause>,
    taken: Vec<Step>,
    retries: usize,
    lost_reported: bool,
    mixer_checked: bool,
    /// Another device was just picked and has not been tried yet.
    fresh_device: bool,
    /// The file is being started again; what was tried so far still counts.
    restarting: bool,
    failed_device: Option<String>,
    last_track: Option<String>,
    position: Option<f64>,
    /// Where a file that is started again has to go on.
    resume_at: Option<f64>,
    device_list: DeviceListWatch,
    /// When to tell the interface that the devices changed.
    tell_devices: Option<Instant>,
    seen_changes: u64,
}

impl AudioWatch {
    /// How long the event loop may sleep, in seconds.
    pub fn wait(&self) -> f64 {
        const IDLE: f64 = 0.5;
        self.due.map_or(IDLE, |due| {
            due.saturating_duration_since(Instant::now()).as_secs_f64().min(IDLE)
        })
    }

    pub fn on_event(&mut self, event: &Event, mpv: &Mpv, requests: &AudioRequests) {
        match event {
            Event::StartFile if self.restarting => self.restarting = false,
            Event::StartFile => {
                if let Ok(mut track) = requests.track.lock() {
                    *track = None;
                }
                *self = Self {
                    seen_changes: self.seen_changes,
                    device_list: self.device_list,
                    tell_devices: self.tell_devices,
                    ..Self::default()
                };
            }
            Event::FileLoaded => {
                if let Some(at) = self.resume_at {
                    let _ = mpv.command("seek", &[&format!("{:.3}", at), "absolute+exact"]);
                }
            }
            Event::PropertyChange { name, change: PropertyData::Double(at), .. }
                if *name == "time-pos" && self.resume_at.is_none() =>
            {
                self.position = Some(*at);
            }
            Event::PropertyChange { name, .. } if *name == DEVICE_LIST => {
                self.device_list_reported(requests.watch_devices.load(Ordering::Relaxed));
            }
            Event::PlaybackRestart => {
                self.due.get_or_insert_with(|| Instant::now() + START_GRACE);
            }
            Event::LogMessage { prefix, level, text, .. } => {
                if let Some(cause) = cause_of(prefix, level, text) {
                    self.cause = Some(cause);
                    self.fresh_device = false;
                    // A failed retry must not pull the next one forward.
                    if self.retries == 0 {
                        let soon = Instant::now() + AFTER_ERROR;
                        self.due = Some(self.due.map_or(soon, |due| due.min(soon)));
                    }
                } else if *prefix == "cplayer" && text.starts_with("AO: [") {
                    // The output just opened: no need to wait any longer.
                    self.due = Some(Instant::now());
                }
            }
            _ => {}
        }
    }

    /// A device that comes back is tried at once, and then more often again: it
    /// can be listed a while before it opens.
    fn device_list_reported(&mut self, wanted: bool) {
        if wanted {
            self.tell_devices = Some(Instant::now() + AFTER_DEVICE_CHANGE);
        }
        if self.device_list == DeviceListWatch::Starting {
            self.device_list = DeviceListWatch::On;
        } else if self.retries > 0 {
            self.retries = 1;
            self.due = Some(Instant::now() + AFTER_DEVICE_CHANGE);
        }
    }

    fn observe_devices(&mut self, events: &EventContext) {
        if self.device_list == DeviceListWatch::Off
            && events.observe_property(DEVICE_LIST, Format::Node, 0).is_ok()
        {
            self.device_list = DeviceListWatch::Starting;
        }
    }

    fn devices_changed(&mut self, now: Instant) -> Option<Value> {
        self.tell_devices.take_if(|at| *at <= now)?;
        Some(json!({ "event": "audio", "state": "devices-changed" }))
    }

    /// Does the pending check, if its time has come. Returns an event for the
    /// interface when there is something to say.
    pub fn tick(
        &mut self,
        mpv: &Mpv,
        events: &EventContext,
        requests: &AudioRequests,
    ) -> Option<Value> {
        let changes = requests.device_changes.load(Ordering::Relaxed);
        if changes != self.seen_changes {
            *self = Self {
                seen_changes: changes,
                last_track: self.last_track.take(),
                position: self.position,
                resume_at: self.resume_at,
                device_list: self.device_list,
                tell_devices: self.tell_devices,
                fresh_device: true,
                due: Some(Instant::now() + AFTER_ERROR),
                ..Self::default()
            };
        }
        if requests.watch_devices.load(Ordering::Relaxed) {
            self.observe_devices(events);
        }
        if let Some(report) = self.devices_changed(Instant::now()) {
            return Some(report);
        }
        if self.due.is_none_or(|due| Instant::now() < due) {
            return None;
        }
        self.due = None;
        let tracks = audio_tracks(mpv);
        match output_state(mpv, &tracks) {
            Output::Playing => self.playing(mpv),
            Output::Off => None,
            Output::Waiting => {
                self.due = Some(Instant::now() + START_GRACE);
                None
            }
            Output::Lost => self.lost(mpv, events, requests, &tracks),
        }
    }

    fn playing(&mut self, mpv: &Mpv) -> Option<Value> {
        self.last_track = text_property(mpv, "aid");
        self.cause = None;
        self.resume_at = None;
        if !self.taken.is_empty() || self.retries > 0 {
            let steps: Vec<_> = self.taken.drain(..).map(Step::name).collect();
            self.retries = 0;
            self.lost_reported = false;
            self.due = Some(Instant::now() + START_GRACE);
            return Some(json!({
                "event": "audio",
                "state": "recovered",
                "steps": steps,
                "device": self.failed_device.take(),
            }));
        }
        if !self.mixer_checked {
            self.mixer_checked = true;
            if mixer_silent(mpv) {
                return Some(json!({ "event": "audio", "state": "mixer-muted" }));
            }
        }
        None
    }

    fn lost(
        &mut self,
        mpv: &Mpv,
        events: &EventContext,
        requests: &AudioRequests,
        tracks: &[Track],
    ) -> Option<Value> {
        if self.cause == Some(Cause::Decoder) {
            // Another device cannot help a track that cannot be decoded.
            if self.lost_reported {
                return None;
            }
            self.lost_reported = true;
            return Some(json!({ "event": "audio", "state": "undecodable" }));
        }
        let next = if std::mem::take(&mut self.fresh_device) {
            Some(Step::Retry)
        } else {
            self.next_step(mpv)
        };
        if let Some(step) = next {
            eprintln!("[harbor::mpv] no sound ({:?}), trying {}", self.cause, step.name());
            self.apply(step, mpv);
            self.taken.push(step);
            self.due = Some(Instant::now() + AFTER_STEP);
            self.reselect(mpv, requests, tracks);
            return None;
        }
        self.due = Some(Instant::now() + retry_delay(self.retries));
        self.retries += 1;
        self.reselect(mpv, requests, tracks);
        self.observe_devices(events);
        if self.retries > 1 && !self.lost_reported {
            self.lost_reported = true;
            return Some(json!({ "event": "audio", "state": "lost" }));
        }
        None
    }

    fn next_step(&self, mpv: &Mpv) -> Option<Step> {
        steps_for(self.cause, current_setup(mpv))
            .into_iter()
            .find(|step| !self.taken.contains(step))
    }

    /// A file with nothing but sound ends when the output cannot be opened.
    /// Removes a possible cause and starts it again, to go on where it was;
    /// false when there is nothing left to try.
    pub fn restart_file(&mut self, mpv: &Mpv) -> bool {
        let Some(step) = self.next_step(mpv) else {
            return false;
        };
        eprintln!("[harbor::mpv] audio output failed, trying {}", step.name());
        self.apply(step, mpv);
        self.taken.push(step);
        self.resume_at = self.resume_at.or(self.position);
        self.restarting = mpv.command("playlist-play-index", &["0"]).is_ok();
        self.restarting
    }

    fn apply(&mut self, step: Step, mpv: &Mpv) {
        let set = |name: &str, value: &str| {
            if let Err(e) = mpv.set_property(name, value) {
                eprintln!("[harbor::mpv] set {}={:?} failed: {:?}", name, value, e);
            }
        };
        match step {
            Step::Retry => {}
            Step::LeaveExclusive => set("audio-exclusive", "no"),
            Step::DefaultDevice => {
                self.failed_device = text_property(mpv, "audio-device");
                set("audio-device", "auto");
            }
            Step::AnyDriver => set("ao", ""),
            Step::ClearFilters => set("af", ""),
        }
    }

    fn reselect(&self, mpv: &Mpv, requests: &AudioRequests, tracks: &[Track]) {
        let wanted = requests.track.lock().ok().and_then(|t| t.clone());
        if let Some(id) = track_to_restore(tracks, wanted.as_deref(), self.last_track.as_deref()) {
            let _ = mpv.set_property("aid", id.as_str());
        }
    }
}

/// Name of the output device the system uses by default, when it can be told.
pub fn default_output_name() -> Option<String> {
    #[cfg(windows)]
    {
        // Fails when the thread already uses COM another way, which serves as
        // well; only a call that succeeded has to be undone.
        let com = wasapi::initialize_mta();
        let name = wasapi::get_default_device(&wasapi::Direction::Render)
            .and_then(|device| device.get_friendlyname())
            .ok()
            .filter(|name| !name.is_empty());
        if com.is_ok() {
            wasapi::deinitialize();
        }
        name
    }
    #[cfg(not(windows))]
    None
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTest {
    /// The device opened and took the whole tone.
    pub played: bool,
    pub mixer_muted: bool,
    pub error: Option<String>,
}

const TONE_RATE: u32 = 48_000;

/// One second of a soft two-note chime, with silence around it so that devices
/// that wake up slowly do not swallow the beginning.
fn write_tone(path: &std::path::Path) -> Result<(), String> {
    let spec = hound::WavSpec {
        channels: 2,
        sample_rate: TONE_RATE,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };
    let err = |e: hound::Error| format!("tone: {}", e);
    let mut wav = hound::WavWriter::create(path, spec).map_err(err)?;
    let (lead, tone, tail) = (TONE_RATE * 3 / 10, TONE_RATE, TONE_RATE / 5);
    let fade = TONE_RATE as f32 * 0.03;
    for i in 0..lead + tone + tail {
        let mut sample = 0.0f32;
        if i >= lead && i < lead + tone {
            let n = i - lead;
            let hz = if n < tone / 2 { 523.25 } else { 659.25 };
            let half = n % (tone / 2);
            let edge = (half.min(tone / 2 - half) as f32 / fade).min(1.0);
            let phase = n as f32 * hz * std::f32::consts::TAU / TONE_RATE as f32;
            sample = phase.sin() * 0.3 * edge;
        }
        let value = (sample * i16::MAX as f32) as i16;
        wav.write_sample(value).map_err(err)?;
        wav.write_sample(value).map_err(err)?;
    }
    wav.finalize().map_err(err)
}

/// Plays the test tone on `device` through an mpv of its own, set up like the
/// player (`options`: the audio lines of the player's extra options). Blocks
/// for as long as the tone lasts.
pub fn play_test_tone(device: &str, options: &str, unmute: bool) -> Result<AudioTest, String> {
    let file = std::env::temp_dir().join("harbor-audio-test.wav");
    write_tone(&file)?;
    let mpv = Mpv::with_initializer(|init| {
        for (name, value) in
            [("terminal", "no"), ("vo", "null"), ("video", "no"), ("audio-client-name", "Harbor")]
        {
            init.set_property(name, value)?;
        }
        Ok(())
    })
    .map_err(|e| format!("mpv init: {}", e))?;
    for line in options.lines() {
        if let Some((name, value)) = line.trim().trim_start_matches("--").split_once('=') {
            if name.starts_with("audio-") || name == "ao" {
                let _ = mpv.set_property(name.trim(), value.trim());
            }
        }
    }
    mpv.set_property("audio-device", if device.is_empty() { "auto" } else { device })
        .map_err(|e| format!("audio-device: {}", e))?;
    if let Ok(level) = std::ffi::CString::new("error") {
        unsafe { libmpv2_sys::mpv_request_log_messages(mpv.ctx.as_ptr(), level.as_ptr()) };
    }
    let mut events = EventContext::new(mpv.ctx);
    let path = file.to_string_lossy();
    mpv.command("loadfile", &[path.as_ref()]).map_err(|e| format!("loadfile: {}", e))?;

    let mut result = AudioTest { played: false, mixer_muted: false, error: None };
    let mut opened = false;
    let until = Instant::now() + Duration::from_secs(6);
    while Instant::now() < until {
        match events.wait_event(0.05) {
            Some(Ok(Event::LogMessage { prefix, text, .. })) if prefix.starts_with("ao") => {
                result.error.get_or_insert_with(|| text.trim().to_string());
            }
            Some(Ok(Event::EndFile(reason))) => {
                result.played = opened && reason == 0;
                break;
            }
            Some(Err(libmpv2::Error::Raw(code))) => {
                result.error.get_or_insert_with(|| format!("mpv error {}", code));
                break;
            }
            _ => {}
        }
        if !opened && text_property(&mpv, "current-ao").is_some() {
            opened = true;
            if unmute {
                let _ = mpv.set_property("ao-mute", "no");
                if mixer_silent(&mpv) {
                    let _ = mpv.set_property("ao-volume", "100");
                }
            }
            result.mixer_muted = mixer_silent(&mpv);
        }
    }
    if result.played {
        result.error = None;
    }
    let _ = std::fs::remove_file(&file);
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALL: Setup = Setup { device: true, exclusive: true, driver: true, filters: true };

    #[test]
    fn silence_is_traced_to_its_cause() {
        let cause = |p, t| cause_of(p, "error", t);
        assert_eq!(
            cause("cplayer", "Could not open/initialize audio device -> no sound.\n"),
            Some(Cause::Device)
        );
        assert_eq!(cause("cplayer", "Audio filter initialized failed!\n"), Some(Cause::Filters));
        assert_eq!(
            cause("ad", "Failed to initialize a decoder for codec 'ac4'.\n"),
            Some(Cause::Decoder)
        );
        assert_eq!(cause("vd", "Failed to initialize a decoder for codec 'hevc'.\n"), None);
        assert_eq!(cause_of("cplayer", "v", "Could not open/initialize audio device"), None);
    }

    #[test]
    fn steps_only_touch_what_is_set() {
        assert!(steps_for(Some(Cause::Device), Setup::default()).is_empty());
        assert_eq!(
            steps_for(Some(Cause::Device), Setup { device: true, ..Setup::default() }),
            [Step::DefaultDevice]
        );
        assert_eq!(steps_for(Some(Cause::Filters), ALL)[0], Step::ClearFilters);
        assert_eq!(
            steps_for(None, ALL),
            [Step::LeaveExclusive, Step::DefaultDevice, Step::AnyDriver, Step::ClearFilters]
        );
    }

    #[test]
    fn silence_is_never_given_up_on() {
        assert_eq!(retry_delay(0), Duration::from_secs(2));
        assert_eq!(retry_delay(RETRY_DELAYS.len()), SLOW_RETRY);
        assert_eq!(retry_delay(1000), SLOW_RETRY);
    }

    #[test]
    fn a_returning_device_is_tried_at_once() {
        let mut watch = AudioWatch {
            retries: 9,
            due: Some(Instant::now() + SLOW_RETRY),
            device_list: DeviceListWatch::Starting,
            ..AudioWatch::default()
        };
        watch.device_list_reported(false);
        assert_eq!(watch.retries, 9, "the first report is no change");
        watch.device_list_reported(false);
        assert!(watch.due.unwrap() <= Instant::now() + AFTER_DEVICE_CHANGE);
        assert_eq!(watch.retries, 1);

        let mut heard = AudioWatch { device_list: DeviceListWatch::On, ..AudioWatch::default() };
        heard.device_list_reported(false);
        assert!(heard.due.is_none(), "sound that plays is left alone");
        assert!(heard.tell_devices.is_none(), "nobody asked");
    }

    #[test]
    fn the_interface_hears_of_devices_while_it_waits_for_one() {
        // The sound plays through the default device. The list as it stands
        // counts too: the device can be back before the watch began.
        for device_list in [DeviceListWatch::Starting, DeviceListWatch::On] {
            let mut watch = AudioWatch { device_list, ..AudioWatch::default() };
            watch.device_list_reported(true);
            watch.device_list_reported(true);
            assert!(watch.due.is_none(), "sound that plays is left alone");
            assert_eq!(watch.devices_changed(Instant::now()), None, "the list is still changing");
            let later = Instant::now() + AFTER_DEVICE_CHANGE;
            assert_eq!(watch.devices_changed(later).unwrap()["state"], "devices-changed");
            assert_eq!(watch.devices_changed(later), None, "said once");
        }
    }

    #[test]
    fn the_wanted_track_comes_back() {
        let track = |id: &str, default| Track { id: id.into(), default };
        let tracks = [track("1", false), track("2", true), track("3", false)];
        let pick = |w, l| track_to_restore(&tracks, w, l);
        assert_eq!(pick(Some("3"), Some("1")).as_deref(), Some("3"));
        assert_eq!(pick(Some("9"), Some("1")).as_deref(), Some("1"));
        assert_eq!(pick(None, None).as_deref(), Some("2"));
        assert_eq!(track_to_restore(&tracks[..1], None, None).as_deref(), Some("1"));
        assert_eq!(track_to_restore(&[], Some("1"), None), None);
    }

    #[test]
    fn verbose_lines_with_urls_stay_private() {
        assert!(forward_log("ao/wasapi", "v", "Selecting default"));
        assert!(forward_log("cplayer", "info", "AO: [wasapi] 48000Hz stereo 2ch float"));
        assert!(forward_log("ffmpeg", "error", "anything"));
        assert!(!forward_log("cplayer", "v", "Run command: loadfile https://host/token"));
        assert!(!forward_log("ffmpeg/demuxer", "v", "Opening 'https://host/token'"));
    }
}
