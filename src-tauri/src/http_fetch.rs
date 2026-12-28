use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::http::{Request, Response};
use tokio::sync::Notify;

const BROWSER_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/// One client for everything: it keeps its connections. With one of its own every
/// request would open a new connection, which on a line of 130 ms takes 260 ms
/// before the first byte of the question is on its way. `proxied`: through the
/// proxy that is set up in Windows, if there is one.
fn client(proxied: bool) -> Result<reqwest::Client, String> {
    static DIRECT: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    if !proxied {
        let made = DIRECT.get_or_init(|| builder().no_proxy().build().ok());
        return made.clone().ok_or_else(|| "client".to_string());
    }
    let mut made = through_proxy().lock().map_err(|_| "client".to_string())?;
    if made.is_none() {
        *made = builder().build().ok();
    }
    made.clone().ok_or_else(|| "client".to_string())
}

/// A host that is there takes the connection long before that.
fn builder() -> reqwest::ClientBuilder {
    reqwest::Client::builder().connect_timeout(Duration::from_secs(8))
}

fn through_proxy() -> &'static Mutex<Option<reqwest::Client>> {
    static PROXIED: Mutex<Option<reqwest::Client>> = Mutex::new(None);
    &PROXIED
}

/// How many could not be reached one after the other.
static UNREACHED: AtomicUsize = AtomicUsize::new(0);
const NOBODY: usize = 3;

/// A client knows the proxy that was set up when it was made. When nobody can be
/// reached, a proxy may have been switched on or off since: the next one looks again.
/// One host that is away is no reason to: the connections to the others stay open.
fn heard(answer: Result<reqwest::Response, reqwest::Error>) -> Result<reqwest::Response, reqwest::Error> {
    match &answer {
        Err(why) if why.is_connect() || why.is_timeout() => {
            if UNREACHED.fetch_add(1, Ordering::Relaxed) + 1 >= NOBODY {
                UNREACHED.store(0, Ordering::Relaxed);
                if let Ok(mut made) = through_proxy().lock() {
                    *made = None;
                }
            }
        }
        _ => UNREACHED.store(0, Ordering::Relaxed),
    }
    answer
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HarborFetchArgs {
    pub url: String,
    pub method: Option<String>,
    pub headers: Option<HashMap<String, String>>,
    pub body: Option<String>,
    pub timeout_ms: Option<u64>,
    #[serde(default)]
    pub proxied: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HarborFetchResponse {
    pub status: u16,
    pub ok: bool,
    pub body: String,
    pub content_type: Option<String>,
}

#[tauri::command]
pub async fn harbor_fetch(args: HarborFetchArgs) -> Result<HarborFetchResponse, String> {
    let timeout = Duration::from_millis(args.timeout_ms.unwrap_or(30_000));
    let method = args
        .method
        .as_deref()
        .unwrap_or("GET")
        .to_uppercase();
    let parsed_method = reqwest::Method::from_bytes(method.as_bytes())
        .map_err(|e| format!("method: {}", e))?;

    let mut req = client(args.proxied)?.request(parsed_method, &args.url).timeout(timeout);

    let mut has_user_agent = false;
    if let Some(headers) = args.headers {
        for (k, v) in headers {
            if k.eq_ignore_ascii_case("user-agent") {
                has_user_agent = true;
            }
            req = req.header(k, v);
        }
    }
    if !has_user_agent {
        req = req.header("User-Agent", BROWSER_UA);
    }
    req = req.header("Accept", "application/json, text/plain, */*");
    req = req.header("Accept-Language", "en-US,en;q=0.9");

    if let Some(body) = args.body {
        req = req.body(body);
    }

    let answer = req.send().await;
    let answer = if args.proxied { heard(answer) } else { answer };
    let res = answer.map_err(|e| format!("send: {}", e))?;
    let status = res.status().as_u16();
    let ok = res.status().is_success();
    let content_type = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());
    let body = res.text().await.unwrap_or_default();

    Ok(HarborFetchResponse {
        status,
        ok,
        body,
        content_type,
    })
}

/// Whether the line to the internet is one that is paid for by the megabyte, or has an end
/// (a phone's, most often): Windows knows, or was told so by the user.
#[tauri::command]
pub async fn line_is_metered() -> bool {
    #[cfg(windows)]
    {
        use windows::Networking::Connectivity::{NetworkCostType, NetworkInformation};
        let cost = NetworkInformation::GetInternetConnectionProfile().and_then(|line| line.GetConnectionCost()).and_then(|cost| cost.NetworkCostType());
        matches!(cost, Ok(NetworkCostType::Fixed | NetworkCostType::Variable))
    }
    #[cfg(not(windows))]
    false
}

const PICTURE_TIMEOUT: Duration = Duration::from_secs(120);
/// A picture may take its time on a slow line, but not without a single byte for this
/// long: its place is needed, and asking again is quicker than waiting for this one.
const SILENT: Duration = Duration::from_secs(if cfg!(test) { 1 } else { 12 });

async fn in_time<T>(it: impl std::future::Future<Output = T>) -> Result<T, u16> {
    tokio::time::timeout(SILENT, it).await.map_err(|_| 504)
}

/// The pictures on their way, by the tag the interface gave them.
fn underway() -> &'static Mutex<HashMap<String, Arc<Notify>>> {
    static ALL: OnceLock<Mutex<HashMap<String, Arc<Notify>>>> = OnceLock::new();
    ALL.get_or_init(Default::default)
}

/// More than any poster or backdrop has.
const PICTURE_MOST: usize = 40 * 1024 * 1024;

/// Hands the interface the bytes of a picture from a host that does not let web
/// pages read them: `harborpic://localhost/?u=<address>`. `n` asks for the first
/// bytes only. Pictures and https alone: it is no way around the browser's rules
/// for anything else. `t` gives it a tag and `stop` with that tag ends it:
/// the webview does not say when a page no longer wants an answer. `harbor-took` tells
/// how many milliseconds the bytes took, from the first of them on.
pub async fn picture(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let origin = request.headers().get("origin").and_then(|o| o.to_str().ok()).filter(|o| is_own(o));
    let read = match origin {
        Some(_) => read_or_stop(&request.uri().to_string()).await,
        None => Err(403),
    };
    let status = read.as_ref().err().copied().unwrap_or(200);
    let mut answer = Response::builder().status(status).header("cache-control", "no-store");
    if let Some(origin) = origin {
        answer = answer.header("access-control-allow-origin", origin);
    }
    let Ok(Picture { kind, bytes, took }) = read else {
        return answer.body(Vec::new()).unwrap_or_default();
    };
    answer = answer.header("harbor-took", took.as_millis().to_string()).header("access-control-expose-headers", "harbor-took");
    if !kind.is_empty() {
        answer = answer.header("content-type", kind);
    }
    answer.body(bytes).unwrap_or_default()
}

#[derive(Debug)]
struct Picture {
    kind: String,
    bytes: Vec<u8>,
    took: Duration,
}

/// The interface itself, not a page that it embeds.
fn is_own(origin: &str) -> bool {
    matches!(origin, "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost")
        || (cfg!(debug_assertions) && origin.starts_with("http://localhost:"))
}

fn part(asked: &str, name: &str) -> Option<String> {
    let asked = url::Url::parse(asked).ok()?;
    let found = asked.query_pairs().find(|(k, _)| k == name).map(|(_, v)| v.into_owned());
    found
}

async fn read_or_stop(asked: &str) -> Result<Picture, u16> {
    let all = || underway().lock().map_err(|_| 500u16);
    if let Some(tag) = part(asked, "stop") {
        if let Some(it) = all()?.remove(&tag) {
            it.notify_one();
        }
        return Err(204);
    }
    let Some(tag) = part(asked, "t") else {
        return read_picture(asked).await;
    };
    let stopped = Arc::new(Notify::new());
    all()?.insert(tag.clone(), stopped.clone());
    let read = tokio::select! {
        read = read_picture(asked) => read,
        _ = stopped.notified() => Err(499),
    };
    all()?.remove(&tag);
    read
}

/// The status when there is no picture.
async fn read_picture(asked: &str) -> Result<Picture, u16> {
    let part = |name: &str| part(asked, name);
    let address = part("u").filter(|u| u.starts_with("https://")).ok_or(400u16)?;
    let first = part("n").and_then(|n| n.parse::<usize>().ok());
    let most = first.unwrap_or(PICTURE_MOST).min(PICTURE_MOST);

    let mut req = client(true)
        .map_err(|_| 502u16)?
        .get(&address)
        .timeout(PICTURE_TIMEOUT)
        .header("User-Agent", BROWSER_UA)
        .header("Accept", "image/*,*/*;q=0.5");
    if first.is_some() {
        req = req.header("Range", format!("bytes=0-{}", most.saturating_sub(1))).header("Accept-Encoding", "identity");
    }
    let res = heard(in_time(req.send()).await?).map_err(|_| 502u16)?;
    if !res.status().is_success() {
        return Err(res.status().as_u16());
    }
    let kind = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    if !is_picture(&kind) {
        return Err(415);
    }
    let mut bytes = Vec::with_capacity(res.content_length().unwrap_or(0).min(most as u64) as usize);
    let mut body = res.bytes_stream();
    let began = Instant::now();
    while let Some(chunk) = in_time(body.next()).await? {
        bytes.extend_from_slice(&chunk.map_err(|_| 502u16)?);
        if bytes.len() >= most {
            // A host that does not know ranges sends the whole file.
            if first.is_none() {
                return Err(413);
            }
            bytes.truncate(most);
            break;
        }
    }
    Ok(Picture { kind, bytes, took: began.elapsed() })
}

/// Some hosts give their pictures no type, or the one for any file.
fn is_picture(kind: &str) -> bool {
    let kind = kind.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    kind.is_empty() || kind.starts_with("image/") || matches!(kind.as_str(), "application/octet-stream" | "binary/octet-stream")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_interface_may_ask() {
        assert!(is_own("http://tauri.localhost"));
        assert!(is_own("tauri://localhost"));
        for other in ["https://www.youtube.com", "http://tauri.localhost.example.com", "null", ""] {
            assert!(!is_own(other), "{other}");
        }
    }

    #[test]
    fn only_pictures_are_handed_out() {
        for kind in ["image/jpeg", "Image/PNG", "image/webp; charset=binary", "binary/octet-stream", ""] {
            assert!(is_picture(kind), "{kind}");
        }
        for kind in ["text/html", "application/json; charset=utf-8", "text/plain"] {
            assert!(!is_picture(kind), "{kind}");
        }
    }

    #[tokio::test]
    async fn the_proxy_is_looked_for_again_when_nobody_can_be_reached() {
        let ask = || async { heard(reqwest::Client::builder().no_proxy().build().unwrap().get("https://127.0.0.1:1/").send().await) };
        client(true).unwrap();
        for _ in 1..NOBODY {
            assert!(ask().await.is_err());
        }
        assert!(through_proxy().lock().unwrap().is_some(), "one host that is away changes nothing");
        assert!(ask().await.is_err());
        assert!(through_proxy().lock().unwrap().is_none());
    }

    #[tokio::test]
    async fn a_picture_that_is_no_longer_wanted_is_stopped() {
        // Listens and never answers, as a host that hangs does.
        let silent = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let asked = format!("harborpic://localhost/?t=7&u=https%3A%2F%2F{}%2Fa.png", silent.local_addr().unwrap());
        let read = tokio::spawn(async move { read_or_stop(&asked).await });
        while !underway().lock().unwrap().contains_key("7") {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        assert_eq!(read_or_stop("harborpic://localhost/?stop=7").await.unwrap_err(), 204);
        let ended = tokio::time::timeout(Duration::from_secs(5), read).await.unwrap().unwrap();
        assert_eq!(ended.unwrap_err(), 499);
        assert!(underway().lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_host_that_says_nothing_is_not_waited_for() {
        let silent = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let asked = format!("harborpic://localhost/?u=https%3A%2F%2F{}%2Fa.png", silent.local_addr().unwrap());
        assert_eq!(read_picture(&asked).await.unwrap_err(), 504);
    }

    #[tokio::test]
    async fn an_address_that_is_not_https_is_refused() {
        for asked in ["harborpic://localhost/", "harborpic://localhost/?u=http%3A%2F%2F192.168.1.1%2Fa.png", "harborpic://localhost/?u=file%3A%2F%2F%2Fc%3A%2Fa.png"] {
            assert_eq!(read_picture(asked).await.unwrap_err(), 400, "{asked}");
        }
    }
}
