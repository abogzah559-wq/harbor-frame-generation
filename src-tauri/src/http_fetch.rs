use std::collections::HashMap;
use std::sync::OnceLock;
use std::time::Duration;

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::http::{Request, Response};

const BROWSER_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/// One client for everything: it keeps its connections. With one of its own every
/// request would open a new connection, which on a line of 130 ms takes 260 ms
/// before the first byte of the question is on its way. `proxied`: through the
/// proxy that is set up in Windows, if there is one.
fn client(proxied: bool) -> Result<&'static reqwest::Client, String> {
    static DIRECT: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    static PROXIED: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    let made = if proxied {
        PROXIED.get_or_init(|| reqwest::Client::builder().build().ok())
    } else {
        DIRECT.get_or_init(|| reqwest::Client::builder().no_proxy().build().ok())
    };
    made.as_ref().ok_or_else(|| "client".to_string())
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

    let res = req.send().await.map_err(|e| format!("send: {}", e))?;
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

const PICTURE_TIMEOUT: Duration = Duration::from_secs(120);
/// More than any poster or backdrop has.
const PICTURE_MOST: usize = 40 * 1024 * 1024;

/// Hands the interface the bytes of a picture from a host that does not let web
/// pages read them: `harborpic://localhost/?u=<address>`. `n` asks for the first
/// bytes only. Pictures and https alone: it is no way around the browser's rules
/// for anything else.
pub async fn picture(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let origin = request.headers().get("origin").and_then(|o| o.to_str().ok()).filter(|o| is_own(o));
    let (status, kind, bytes) = match origin {
        Some(_) => read_picture(&request.uri().to_string()).await.unwrap_or_else(|status| (status, String::new(), Vec::new())),
        None => (403, String::new(), Vec::new()),
    };
    let mut answer = Response::builder().status(status).header("cache-control", "no-store");
    if let Some(origin) = origin {
        answer = answer.header("access-control-allow-origin", origin);
    }
    if !kind.is_empty() {
        answer = answer.header("content-type", kind);
    }
    answer.body(bytes).unwrap_or_default()
}

/// The interface itself, not a page that it embeds.
fn is_own(origin: &str) -> bool {
    matches!(origin, "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost")
        || (cfg!(debug_assertions) && origin.starts_with("http://localhost:"))
}

/// Status, content type and bytes; the status alone when there is no picture.
async fn read_picture(asked: &str) -> Result<(u16, String, Vec<u8>), u16> {
    let asked = url::Url::parse(asked).map_err(|_| 400u16)?;
    let part = |name: &str| asked.query_pairs().find(|(k, _)| k == name).map(|(_, v)| v.into_owned());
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
    let res = req.send().await.map_err(|_| 502u16)?;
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
    while let Some(chunk) = body.next().await {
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
    Ok((200, kind, bytes))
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
    async fn an_address_that_is_not_https_is_refused() {
        for asked in ["harborpic://localhost/", "harborpic://localhost/?u=http%3A%2F%2F192.168.1.1%2Fa.png", "harborpic://localhost/?u=file%3A%2F%2F%2Fc%3A%2Fa.png"] {
            assert_eq!(read_picture(asked).await.unwrap_err(), 400, "{asked}");
        }
    }
}
