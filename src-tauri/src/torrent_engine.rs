mod cache_sweep;
mod dht_boot;
mod netcheck;
mod selftest;
mod stream_route;
mod swarm;
mod trackers;

use std::collections::HashSet;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use librqbit::api::TorrentIdOrHash;
use librqbit::dht::{Dht, PersistentDhtConfig};
use librqbit::{AddTorrent, AddTorrentOptions, PeerConnectionOptions, Session, SessionOptions, SessionPersistenceConfig};
use serde::Serialize;
use tauri::{AppHandle, Manager};
use tokio::net::TcpListener;
use tokio::time::timeout;

struct EngineState {
    session: Option<Arc<Session>>,
    side_dht: Option<Dht>,
    port: Option<u16>,
    dht_tier: u8,
    ready: bool,
    last_error: Option<String>,
    server: Option<tokio::task::JoinHandle<()>>,
    sweeper: Option<tokio::task::JoinHandle<()>>,
    lan_server: Option<tokio::task::JoinHandle<()>>,
    lan_port: Option<u16>,
    lan_error: Option<String>,
}

fn engine() -> &'static Mutex<EngineState> {
    static S: OnceLock<Mutex<EngineState>> = OnceLock::new();
    S.get_or_init(|| {
        Mutex::new(EngineState {
            session: None,
            side_dht: None,
            port: None,
            dht_tier: 0,
            ready: false,
            last_error: None,
            server: None,
            sweeper: None,
            lan_server: None,
            lan_port: None,
            lan_error: None,
        })
    })
}

pub const LAN_SERVER_PORT: u16 = 11470;

const CACHE_SWEEP_INTERVAL_SECS: u64 = 30;

fn spawn_cache_sweeper(app: AppHandle) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(CACHE_SWEEP_INTERVAL_SECS)).await;
            let cfg = read_config(&app);
            let Ok(dir) = engine_dir(&app, &cfg) else { continue };
            let retention = cfg.retention_hours.unwrap_or(24);
            let max_gb = cfg.max_gb.unwrap_or(0);
            let protect = open_torrent_names();
            let _ = tokio::task::spawn_blocking(move || cache_sweep::run(&dir, retention, max_gb, &protect)).await;
        }
    })
}

/// Top-level cache names used by torrents open in the engine: the torrent's
/// folder (or single file) and its resume files. The sweeper leaves them be.
fn open_torrent_names() -> HashSet<String> {
    let mut names: HashSet<String> = swarm::running()
        .map(|s| s.open_hashes().into_iter().collect())
        .unwrap_or_default();
    let Some(session) = current_session() else {
        return names;
    };
    names.extend(session.with_torrents(|it| {
        let mut out = HashSet::new();
        for (_, t) in it {
            if let Some(name) = t.name() {
                out.insert(name);
            }
            let hash = t.info_hash().as_string();
            out.insert(format!("{hash}.bitv"));
            out.insert(format!("{hash}.torrent"));
        }
        out
    }));
    names
}

fn current_session() -> Option<Arc<Session>> {
    engine().lock().unwrap().session.clone()
}

fn current_side_dht() -> Option<Dht> {
    engine().lock().unwrap().side_dht.clone()
}

fn current_port() -> Option<u16> {
    engine().lock().unwrap().port
}

#[derive(Serialize)]
pub struct EngineStatusDto {
    ready: bool,
    port: Option<u16>,
    active_torrents: usize,
    last_error: Option<String>,
    dht_tier: u8,
    dht_nodes: usize,
}

#[derive(Serialize)]
pub struct EngineFile {
    idx: usize,
    name: String,
    /// With the torrent's name and its folders: "Show S05/Season 5/07.mkv".
    path: String,
    length: u64,
}

impl EngineFile {
    fn new(idx: usize, torrent: Option<&str>, relative: &str, length: u64) -> Self {
        let relative = relative.replace('\\', "/");
        let name = relative.rsplit('/').next().unwrap_or(&relative).to_string();
        // A torrent of one file has the name of that file.
        let path = match torrent {
            Some(t) if !t.is_empty() && t != relative && !relative.starts_with(&format!("{t}/")) => {
                format!("{t}/{relative}")
            }
            _ => relative,
        };
        Self { idx, name, path, length }
    }
}

#[derive(Serialize)]
pub struct AddResult {
    info_hash: String,
    files: Vec<EngineFile>,
    stream_base: String,
}

#[derive(Serialize)]
pub struct TorrentEngineStats {
    peers: usize,
    unchoked: usize,
    downloaded: u64,
    #[serde(rename = "downloadSpeed")]
    download_speed: u64,
    #[serde(rename = "streamProgress")]
    stream_progress: u64,
    #[serde(rename = "streamLen")]
    stream_len: u64,
    #[serde(rename = "peerSearchRunning")]
    peer_search_running: bool,
    finished: bool,
    state: String,
}

async fn new_session(
    dir: &std::path::Path,
    full: bool,
    dht: bool,
    persist_dht: bool,
) -> Result<Arc<Session>, String> {
    Session::new_with_opts(
        dir.to_path_buf(),
        SessionOptions {
            fastresume: true,
            persistence: Some(SessionPersistenceConfig::Json {
                folder: Some(dir.to_path_buf()),
            }),
            disable_dht: !dht,
            disable_dht_persistence: !persist_dht,
            dht_config: persist_dht.then(|| PersistentDhtConfig {
                config_filename: Some(dir.join("dht.json")),
                dump_interval: None,
            }),
            trackers: trackers::as_url_set(),
            listen_port_range: if full { Some(16881..16931) } else { None },
            enable_upnp_port_forwarding: full,
            ..Default::default()
        },
    )
    .await
    .map_err(|e| format!("{e:#}"))
}

#[derive(serde::Serialize, serde::Deserialize, Default, Clone)]
struct EngineConfig {
    dir: Option<String>,
    retention_hours: Option<u64>,
    max_gb: Option<u64>,
    /// The streaming-first engine (seek-first, queue, VPN). On unless turned off.
    #[serde(default)]
    fast_engine: Option<bool>,
    #[serde(default)]
    net: Option<swarm::NetSettings>,
}

fn write_config(app: &AppHandle, cfg: &EngineConfig) -> Result<(), String> {
    let p = config_path(app).ok_or_else(|| "no config path".to_string())?;
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&p, serde_json::to_string(cfg).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

/// A protected network mode (SOCKS5 / WireGuard) is selected for the fast
/// engine: then the classic engine, which always connects directly, must not
/// download anything.
fn protected_mode(cfg: &EngineConfig) -> bool {
    cfg.fast_engine != Some(false) && cfg.net.as_ref().is_some_and(|n| n.is_protected())
}

/// The fast engine, started on first use, unless turned off in Settings.
async fn fast_engine(app: &AppHandle) -> Option<Arc<swarm::Swarm>> {
    let cfg = read_config(app);
    if cfg.fast_engine == Some(false) {
        return None;
    }
    let dir = engine_dir(app, &cfg).ok()?;
    swarm::get(dir, &cfg.net.unwrap_or_default()).await
}

fn config_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join("engine.json"))
}

fn read_config(app: &AppHandle) -> EngineConfig {
    config_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<EngineConfig>(&s).ok())
        .unwrap_or_default()
}

fn engine_dir(app: &AppHandle, cfg: &EngineConfig) -> Result<std::path::PathBuf, String> {
    if let Some(custom) = cfg.dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        return Ok(std::path::PathBuf::from(custom).join("harbor-stream-cache"));
    }
    app.path()
        .app_cache_dir()
        .map_err(|e| e.to_string())
        .map(|d| d.join("engine"))
}

async fn init(app: AppHandle) -> Result<(), String> {
    std::env::set_var("DHT_QUERIES_PER_SECOND", "100");
    let cfg = read_config(&app);
    let dir = engine_dir(&app, &cfg)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    cache_sweep::run(&dir, cfg.retention_hours.unwrap_or(24), cfg.max_gb.unwrap_or(0), &HashSet::new());
    // Behind a VPN / proxy the classic engine only serves the local HTTP
    // route: no DHT and no listening port, so it sends nothing directly.
    let protected = protected_mode(&cfg);
    let (session, dht_tier) = if protected {
        (new_session(&dir, false, false, false).await?, 4u8)
    } else {
        match new_session(&dir, true, true, true).await {
            Ok(s) => (s, 1u8),
            Err(e1) => {
                eprintln!("[torrent-engine] tier1 (inbound + warm dht) unavailable ({e1}); trying no-inbound + warm dht");
                match new_session(&dir, false, true, true).await {
                    Ok(s) => (s, 2u8),
                    Err(e2) => {
                        eprintln!("[torrent-engine] tier2 unavailable ({e2}); trying cold ephemeral dht");
                        match new_session(&dir, false, true, false).await {
                            Ok(s) => (s, 3u8),
                            Err(e3) => {
                                eprintln!("[torrent-engine] tier3 (cold dht) unavailable ({e3}); starting without dht");
                                (new_session(&dir, false, false, false).await?, 4u8)
                            }
                        }
                    }
                }
            }
        }
    };
    // Torrents are added on demand when something plays. Ones restored from
    // the last run (Harbor closed mid-episode) would otherwise keep
    // downloading in the background and keep their files fresh forever, so
    // the cache would never expire. Their files stay for the sweeper.
    let restored = session.with_torrents(|it| it.map(|(id, _)| id).collect::<Vec<_>>());
    for id in restored {
        if let Err(e) = session.delete(TorrentIdOrHash::Id(id), false).await {
            eprintln!("[torrent-engine] could not drop restored torrent {id}: {e:#}");
        }
    }
    let side_dht = if protected { None } else { dht_boot::build().await };
    let listener = TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let router = stream_route::router(session.clone());
    let server = tokio::spawn(async move {
        if let Err(e) = axum::serve(listener, router).await {
            eprintln!("[torrent-engine] server error: {e}");
        }
    });
    let sweeper = spawn_cache_sweeper(app.clone());
    let mut st = engine().lock().unwrap();
    if let Some(old) = st.server.take() {
        old.abort();
    }
    if let Some(old) = st.sweeper.take() {
        old.abort();
    }
    st.session = Some(session);
    st.side_dht = side_dht;
    st.port = Some(port);
    st.dht_tier = dht_tier;
    st.ready = true;
    st.last_error = None;
    st.server = Some(server);
    st.sweeper = Some(sweeper);
    eprintln!("[torrent-engine] ready on 127.0.0.1:{port} (dht tier {dht_tier})");
    Ok(())
}

async fn ensure_session(app: &AppHandle) -> Result<Arc<Session>, String> {
    if let Some(s) = current_session() {
        return Ok(s);
    }
    init(app.clone()).await?;
    current_session().ok_or_else(|| "engine failed to initialize".to_string())
}

pub fn ensure_started_on_setup(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = init(app).await {
            eprintln!("[torrent-engine] init failed: {e}");
            let mut st = engine().lock().unwrap();
            st.ready = false;
            st.last_error = Some(e);
        }
    });
}

pub fn stop() {
    let mut st = engine().lock().unwrap();
    if let Some(server) = st.server.take() {
        server.abort();
    }
    if let Some(sweeper) = st.sweeper.take() {
        sweeper.abort();
    }
    st.session = None;
    st.side_dht = None;
    st.port = None;
    st.dht_tier = 0;
    st.ready = false;
}

#[tauri::command]
pub fn torrent_engine_status() -> EngineStatusDto {
    let (port, ready, last_error, dht_tier) = {
        let st = engine().lock().unwrap();
        (st.port, st.ready, st.last_error.clone(), st.dht_tier)
    };
    let active_torrents = current_session()
        .map(|s| s.with_torrents(|t| t.count()))
        .unwrap_or(0);
    let dht_nodes = current_side_dht()
        .map(|d| dht_boot::node_count(&d))
        .unwrap_or(0);
    EngineStatusDto {
        ready,
        port,
        active_torrents,
        last_error,
        dht_tier,
        dht_nodes,
    }
}

fn merge_trackers(trackers: Vec<String>) -> Vec<String> {
    trackers::merge_into(trackers)
}

#[tauri::command]
pub async fn torrent_engine_add(
    app: AppHandle,
    magnet: String,
    trackers: Vec<String>,
    file_idx: Option<usize>,
) -> Result<AddResult, String> {
    let session = ensure_session(&app).await?;
    let protected = protected_mode(&read_config(&app));
    if let Some(fast) = fast_engine(&app).await {
        match fast.add(&magnet, &trackers).await {
            Ok((info_hash, files)) => {
                let narrow = file_idx
                    .filter(|i| files.iter().any(|f| f.idx == *i))
                    .or_else(|| files.iter().max_by_key(|f| f.length).map(|f| f.idx));
                if let Some(idx) = narrow {
                    if let Err(e) = fast.select(&info_hash, idx).await {
                        eprintln!("[torrent-engine] fast engine select failed: {e}");
                    }
                }
                let port = current_port().ok_or_else(|| "engine port unavailable".to_string())?;
                return Ok(AddResult {
                    info_hash,
                    files,
                    stream_base: format!("http://127.0.0.1:{port}/stream"),
                });
            }
            Err(e) if protected => return Err(e),
            Err(e) => eprintln!("[torrent-engine] fast engine add failed, using the classic one: {e}"),
        }
    }
    if protected {
        // never fall back to a direct connection behind the kill switch
        return Err("the protected connection (VPN / proxy) is not available".to_string());
    }
    let seed = match current_side_dht() {
        Some(d) => dht_boot::seed_peers(&d, magnet.as_str(), 40, Duration::from_secs(3)).await,
        None => Vec::new(),
    };
    let opts = AddTorrentOptions {
        overwrite: true,
        paused: true,
        only_files: file_idx.map(|i| vec![i]),
        trackers: Some(merge_trackers(trackers)),
        initial_peers: (!seed.is_empty()).then_some(seed),
        peer_opts: Some(PeerConnectionOptions {
            connect_timeout: Some(Duration::from_secs(7)),
            read_write_timeout: Some(Duration::from_secs(10)),
            keep_alive_interval: None,
        }),
        force_tracker_interval: Some(Duration::from_secs(300)),
        ..Default::default()
    };
    let added = timeout(
        Duration::from_secs(60),
        session.add_torrent(AddTorrent::from_url(magnet.as_str()), Some(opts)),
    )
    .await
    .map_err(|_| "metadata timed out: no peers reached in 60s".to_string())?
    .map_err(|e| format!("{e:#}"))?;
    let handle = added
        .into_handle()
        .ok_or_else(|| "torrent added as list-only".to_string())?;
    let info_hash = format!("{:?}", handle.info_hash());
    let torrent = handle.name();
    let files = handle
        .with_metadata(|m| {
            m.file_infos
                .iter()
                .enumerate()
                .map(|(idx, fi)| {
                    EngineFile::new(idx, torrent.as_deref(), &fi.relative_filename.to_string_lossy(), fi.len)
                })
                .collect::<Vec<_>>()
        })
        .map_err(|e| format!("{e:#}"))?;
    timeout(Duration::from_secs(45), handle.wait_until_initialized())
        .await
        .map_err(|_| "torrent init timed out".to_string())?
        .map_err(|e| format!("{e:#}"))?;
    let narrow_idx = file_idx
        .filter(|&i| i < files.len())
        .or_else(|| files.iter().max_by_key(|f| f.length).map(|f| f.idx));
    if let Some(idx) = narrow_idx {
        let only: HashSet<usize> = HashSet::from([idx]);
        if let Err(e) = session.update_only_files(&handle, &only).await {
            eprintln!("[torrent-engine] initial file narrowing failed: {e:#}");
        }
    }
    let port = current_port().ok_or_else(|| "engine port unavailable".to_string())?;
    Ok(AddResult {
        info_hash,
        files,
        stream_base: format!("http://127.0.0.1:{port}/stream"),
    })
}

fn build_magnet(hash: &str) -> String {
    format!("magnet:?xt=urn:btih:{hash}")
}

pub(crate) async fn ensure_added(
    hash: &str,
    trackers: Vec<String>,
    file_idx: Option<usize>,
) -> Result<(String, Vec<EngineFile>), String> {
    if let Some(fast) = swarm::running().filter(|s| s.has(hash) || s.is_protected()) {
        let (info_hash, files) = fast.add(&build_magnet(hash), &trackers).await?;
        if let Some(idx) = file_idx {
            fast.select(&info_hash, idx).await?;
        }
        return Ok((info_hash, files));
    }
    let session = current_session().ok_or_else(|| "engine not ready".to_string())?;
    let id = TorrentIdOrHash::parse(hash).map_err(|e| e.to_string())?;
    let handle = match session.get(id) {
        Some(h) => h,
        None => {
            let magnet = build_magnet(hash);
            let seed = match current_side_dht() {
                Some(d) => dht_boot::seed_peers(&d, magnet.as_str(), 40, Duration::from_secs(3)).await,
                None => Vec::new(),
            };
            let opts = AddTorrentOptions {
                overwrite: true,
                paused: file_idx.is_none(),
                only_files: file_idx.map(|i| vec![i]),
                trackers: Some(merge_trackers(trackers)),
                initial_peers: (!seed.is_empty()).then_some(seed),
                peer_opts: Some(PeerConnectionOptions {
                    connect_timeout: Some(Duration::from_secs(7)),
                    read_write_timeout: Some(Duration::from_secs(10)),
                    keep_alive_interval: None,
                }),
                force_tracker_interval: Some(Duration::from_secs(300)),
                ..Default::default()
            };
            let added = timeout(
                Duration::from_secs(60),
                session.add_torrent(AddTorrent::from_url(magnet.as_str()), Some(opts)),
            )
            .await
            .map_err(|_| "metadata timed out: no peers reached in 60s".to_string())?
            .map_err(|e| format!("{e:#}"))?;
            let h = added
                .into_handle()
                .ok_or_else(|| "torrent added as list-only".to_string())?;
            timeout(Duration::from_secs(45), h.wait_until_initialized())
                .await
                .map_err(|_| "torrent init timed out".to_string())?
                .map_err(|e| format!("{e:#}"))?;
            h
        }
    };
    let info_hash = format!("{:?}", handle.info_hash());
    let torrent = handle.name();
    let files = handle
        .with_metadata(|m| {
            m.file_infos
                .iter()
                .enumerate()
                .map(|(idx, fi)| {
                    EngineFile::new(idx, torrent.as_deref(), &fi.relative_filename.to_string_lossy(), fi.len)
                })
                .collect::<Vec<_>>()
        })
        .map_err(|e| format!("{e:#}"))?;
    if let Some(idx) = file_idx.filter(|&i| i < files.len()) {
        let only: HashSet<usize> = HashSet::from([idx]);
        let _ = session.update_only_files(&handle, &only).await;
        let _ = session.unpause(&handle).await;
    }
    Ok((info_hash, files))
}

pub fn lan_status() -> (bool, Option<u16>, Option<String>) {
    let st = engine().lock().unwrap();
    (st.lan_server.is_some(), st.lan_port, st.lan_error.clone())
}

pub async fn start_lan_server(app: &AppHandle) -> Result<u16, String> {
    let session = ensure_session(app).await?;
    stop_lan_server();
    let listener = match TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], LAN_SERVER_PORT))).await {
        Ok(l) => l,
        Err(e) => {
            let msg = format!("port {LAN_SERVER_PORT} unavailable: {e}");
            engine().lock().unwrap().lan_error = Some(msg.clone());
            return Err(msg);
        }
    };
    let router = stream_route::router(session);
    let server = tokio::spawn(async move {
        if let Err(e) = axum::serve(listener, router).await {
            eprintln!("[torrent-engine] lan server error: {e}");
        }
    });
    let mut st = engine().lock().unwrap();
    st.lan_server = Some(server);
    st.lan_port = Some(LAN_SERVER_PORT);
    st.lan_error = None;
    Ok(LAN_SERVER_PORT)
}

pub fn stop_lan_server() {
    let mut st = engine().lock().unwrap();
    if let Some(h) = st.lan_server.take() {
        h.abort();
    }
    st.lan_port = None;
}

#[tauri::command]
pub async fn torrent_engine_select(info_hash: String, file_idx: usize) -> Result<(), String> {
    if let Some(fast) = swarm::running().filter(|s| s.has(&info_hash)) {
        return fast.select(&info_hash, file_idx).await;
    }
    let session = current_session().ok_or_else(|| "engine not ready".to_string())?;
    let id = TorrentIdOrHash::parse(&info_hash).map_err(|e| e.to_string())?;
    let handle = session.get(id).ok_or_else(|| "no torrent".to_string())?;
    let only: HashSet<usize> = HashSet::from([file_idx]);
    session.update_only_files(&handle, &only).await.map_err(|e| format!("{e:#}"))?;
    session.unpause(&handle).await.map_err(|e| format!("{e:#}"))?;
    Ok(())
}

#[tauri::command]
pub async fn torrent_engine_stats(
    info_hash: String,
    file_idx: Option<usize>,
) -> Result<TorrentEngineStats, String> {
    if let Some(fast) = swarm::running().filter(|s| s.has(&info_hash)) {
        let (peers, speed, downloaded, progress, len, finished, state) = fast
            .stats(&info_hash, file_idx)
            .await
            .ok_or_else(|| "no torrent".to_string())?;
        return Ok(TorrentEngineStats {
            peers,
            unchoked: peers,
            downloaded,
            download_speed: speed,
            stream_progress: progress,
            stream_len: len,
            peer_search_running: true,
            finished,
            state,
        });
    }
    let session = current_session().ok_or_else(|| "engine not ready".to_string())?;
    let id = TorrentIdOrHash::parse(&info_hash).map_err(|e| e.to_string())?;
    let handle = session.get(id).ok_or_else(|| "no torrent".to_string())?;
    let s = handle.stats();
    let (peers, download_speed, peer_search_running) = match &s.live {
        Some(live) => (
            live.snapshot.peer_stats.live,
            (live.download_speed.mbps * 1024.0 * 1024.0) as u64,
            true,
        ),
        None => (0, 0, false),
    };
    let stream_progress = match file_idx {
        Some(i) => s.file_progress.get(i).copied().unwrap_or(s.progress_bytes),
        None => s.progress_bytes,
    };
    let stream_len = match file_idx {
        Some(i) => handle
            .with_metadata(|m| m.file_infos.get(i).map(|fi| fi.len))
            .ok()
            .flatten()
            .unwrap_or(s.total_bytes),
        None => s.total_bytes,
    };
    Ok(TorrentEngineStats {
        peers,
        unchoked: peers,
        downloaded: s.progress_bytes,
        download_speed,
        stream_progress,
        stream_len,
        peer_search_running,
        finished: s.finished,
        state: format!("{:?}", s.state),
    })
}

#[tauri::command]
pub async fn torrent_engine_remove(app: AppHandle, info_hash: String, delete_files: bool) -> Result<(), String> {
    if let Some(fast) = swarm::running() {
        if fast.remove(&info_hash).await {
            if delete_files {
                // watched to the end with "delete after watching", or no retention
                let cfg = read_config(&app);
                if let Ok(dir) = engine_dir(&app, &cfg) {
                    let data = dir.join("torrentplayer-swarm").join(info_hash.to_ascii_lowercase());
                    let _ = tokio::task::spawn_blocking(move || std::fs::remove_dir_all(data)).await;
                }
            }
            return Ok(());
        }
    }
    let session = current_session().ok_or_else(|| "engine not ready".to_string())?;
    let id = TorrentIdOrHash::parse(&info_hash).map_err(|e| e.to_string())?;
    session
        .delete(id, delete_files)
        .await
        .map_err(|e| format!("{e:#}"))?;
    Ok(())
}

#[tauri::command]
pub async fn torrent_engine_restart(app: AppHandle) -> Result<EngineStatusDto, String> {
    swarm::shutdown().await;
    stop();
    tokio::time::sleep(Duration::from_millis(600)).await;
    init(app).await?;
    Ok(torrent_engine_status())
}

#[tauri::command]
pub async fn torrent_engine_hard_reset(app: AppHandle) -> Result<EngineStatusDto, String> {
    stop();
    swarm::shutdown().await;
    tokio::time::sleep(Duration::from_millis(800)).await;
    let cfg = read_config(&app);
    if let Ok(dir) = engine_dir(&app, &cfg) {
        let _ = std::fs::remove_dir_all(&dir);
    }
    engine().lock().unwrap().last_error = None;
    init(app).await?;
    Ok(torrent_engine_status())
}

#[tauri::command]
pub async fn torrent_engine_set_options(
    app: AppHandle,
    dir: Option<String>,
    retention_hours: u64,
    max_gb: u64,
    restart: bool,
) -> Result<EngineStatusDto, String> {
    // keep the other saved settings (network, fast engine)
    let mut cfg = read_config(&app);
    cfg.dir = dir.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    cfg.retention_hours = Some(retention_hours);
    cfg.max_gb = Some(max_gb);
    write_config(&app, &cfg)?;
    if restart {
        swarm::shutdown().await;
        stop();
        tokio::time::sleep(Duration::from_millis(600)).await;
        init(app).await?;
    }
    Ok(torrent_engine_status())
}

#[tauri::command]
pub async fn torrent_engine_selftest(app: AppHandle) -> selftest::SelfTestResult {
    selftest::run(app).await
}

/// The player's position, so the fast engine fetches what is needed next.
#[tauri::command]
pub async fn torrent_engine_playhead(
    info_hash: String,
    file_idx: usize,
    position: f64,
    duration: Option<f64>,
) -> Result<(), String> {
    if let Some(fast) = swarm::running().filter(|s| s.has(&info_hash)) {
        fast.playhead(&info_hash, file_idx, position, duration).await;
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FastEngineState {
    enabled: bool,
    running: bool,
    net: swarm::NetSettings,
    status: Option<torrentplayer_net::NetworkStatus>,
}

fn fast_state(app: &AppHandle) -> FastEngineState {
    let cfg = read_config(app);
    let running = swarm::running();
    FastEngineState {
        enabled: cfg.fast_engine != Some(false),
        running: running.is_some(),
        net: cfg.net.unwrap_or_default(),
        status: running.map(|s| s.network_status()),
    }
}

#[tauri::command]
pub async fn torrent_engine_fast_get(app: AppHandle) -> FastEngineState {
    fast_state(&app)
}

/// Turns the fast engine on or off and saves its network settings. A new
/// network mode applies at once; in SOCKS5 and WireGuard modes nothing is
/// sent unless the proxy or tunnel works (kill switch).
#[tauri::command]
pub async fn torrent_engine_fast_set(
    app: AppHandle,
    enabled: bool,
    net: swarm::NetSettings,
) -> Result<FastEngineState, String> {
    let mut cfg = read_config(&app);
    let was_enabled = cfg.fast_engine != Some(false);
    let was_protected = protected_mode(&cfg);
    cfg.fast_engine = Some(enabled);
    cfg.net = Some(net.clone());
    write_config(&app, &cfg)?;
    if !enabled && was_enabled {
        swarm::shutdown().await;
    } else if let Some(fast) = swarm::running() {
        fast.apply_network(&net).await?;
    } else if enabled {
        let _ = fast_engine(&app).await;
    }
    if was_protected != protected_mode(&cfg) {
        // the classic engine turns its DHT and listening port off (or back
        // on) to match: behind a VPN / proxy it must send nothing directly
        stop();
        tokio::time::sleep(Duration::from_millis(400)).await;
        init(app.clone()).await?;
    }
    Ok(fast_state(&app))
}

#[cfg(test)]
mod tests {
    use super::EngineFile;

    #[test]
    fn a_file_keeps_its_folders_and_the_name_of_the_torrent() {
        let f = EngineFile::new(3, Some("Show S05"), "Season 5/07.mkv", 9);
        assert_eq!((f.name.as_str(), f.path.as_str()), ("07.mkv", "Show S05/Season 5/07.mkv"));
        let f = EngineFile::new(0, Some("Show S05"), "Show S05\\07.mkv", 9);
        assert_eq!((f.name.as_str(), f.path.as_str()), ("07.mkv", "Show S05/07.mkv"));
        let f = EngineFile::new(0, Some("Film.mkv"), "Film.mkv", 9);
        assert_eq!((f.name.as_str(), f.path.as_str()), ("Film.mkv", "Film.mkv"));
        let f = EngineFile::new(0, None, "a/b.mkv", 9);
        assert_eq!((f.name.as_str(), f.path.as_str()), ("b.mkv", "a/b.mkv"));
    }
}
