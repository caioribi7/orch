//! ORCH Bridge: a ponte entre os agentes (CLI `orch`) e o app.
//!
//! - Servidor HTTP mínimo, só em 127.0.0.1, numa porta aleatória. A porta fica em
//!   `~/.orch/bridge.json` para o CLI se achar de novo se ela mudar (app reiniciou, PC dormiu).
//! - Cada terminal recebe um token = HMAC-SHA256(segredo, id do nó). O segredo mora em
//!   `~/.orch/bridge.key`. O token é estável: uma sessão tmux que sobrevive ao app continua válida.
//! - O servidor só confere o token e repassa o pedido para quem chamou `serve` (o app, que conhece
//!   o canvas e as regras de alcance).
//!
//! Protocolo: `POST /v1/call` com `Authorization: Bearer <token>`, `X-Orch-Node: <id>` e corpo JSON
//! `{"argv": [...], "stdin": "...", "timeout": segundos}`. A resposta é o JSON que o app devolver.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU16, Ordering};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub const KEY_FILE: &str = "bridge.key";
pub const INFO_FILE: &str = "bridge.json";
const MAX_BODY: usize = 8 * 1024 * 1024;

// ---------- token ----------

fn hmac_sha256(key: &[u8], msg: &[u8]) -> [u8; 32] {
    let mut k = [0u8; 64];
    if key.len() > 64 {
        k[..32].copy_from_slice(&Sha256::digest(key));
    } else {
        k[..key.len()].copy_from_slice(key);
    }
    let mut ipad = [0x36u8; 64];
    let mut opad = [0x5cu8; 64];
    for i in 0..64 {
        ipad[i] ^= k[i];
        opad[i] ^= k[i];
    }
    let inner = Sha256::new().chain_update(ipad).chain_update(msg).finalize();
    Sha256::new().chain_update(opad).chain_update(inner).finalize().into()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Token do terminal `node`.
pub fn token(secret: &[u8], node: &str) -> String {
    hex(&hmac_sha256(secret, node.as_bytes()))
}

/// Compara em tempo constante (não vaza quantos caracteres bateram).
pub fn verify(secret: &[u8], node: &str, tok: &str) -> bool {
    let want = token(secret, node);
    want.len() == tok.len() && want.bytes().zip(tok.bytes()).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

/// Lê o segredo de `root/bridge.key` ou cria um novo (32 bytes aleatórios, em hex).
pub fn load_or_create_secret(root: &Path) -> std::io::Result<Vec<u8>> {
    let path = root.join(KEY_FILE);
    if let Ok(s) = std::fs::read_to_string(&path) {
        let s = s.trim();
        if s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Ok(s.as_bytes().to_vec());
        }
    }
    let mut buf = [0u8; 32];
    getrandom::fill(&mut buf).map_err(|e| std::io::Error::other(e.to_string()))?;
    let s = hex(&buf);
    std::fs::create_dir_all(root)?;
    std::fs::write(&path, &s)?;
    Ok(s.into_bytes())
}

// ---------- servidor ----------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BridgeInfo {
    pub port: u16,
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CallBody {
    #[serde(default)]
    pub argv: Vec<String>,
    #[serde(default)]
    pub stdin: Option<String>,
    #[serde(default)]
    pub timeout: Option<u64>,
}

/// Pedido já autenticado: `node` é quem pediu.
#[derive(Debug, Clone)]
pub struct Request {
    pub node: String,
    pub body: CallBody,
}

pub struct Response {
    pub status: u16,
    pub body: String,
}

impl Response {
    pub fn error(status: u16, msg: &str) -> Self {
        Self { status, body: serde_json::json!({ "ok": false, "error": msg }).to_string() }
    }
}

pub type Handler = Arc<dyn Fn(Request) -> Response + Send + Sync>;

/// Sobe o servidor numa thread. Devolve a porta atual (pode mudar se o listener precisar reabrir).
pub fn serve(root: PathBuf, secret: Vec<u8>, handler: Handler) -> std::io::Result<Arc<AtomicU16>> {
    let listener = TcpListener::bind("127.0.0.1:0")?;
    let port = Arc::new(AtomicU16::new(listener.local_addr()?.port()));
    write_info(&root, port.load(Ordering::Relaxed))?;
    let port2 = port.clone();
    let secret = Arc::new(secret);
    std::thread::Builder::new().name("orch-bridge".into()).spawn(move || {
        let mut listener = listener;
        let mut errors = 0u32;
        loop {
            match listener.accept() {
                Ok((stream, _)) => {
                    errors = 0;
                    let (secret, handler) = (secret.clone(), handler.clone());
                    let _ = std::thread::Builder::new()
                        .name("orch-bridge-conn".into())
                        .spawn(move || handle_conn(stream, &secret, &handler));
                }
                Err(_) => {
                    // Listener quebrado (ex.: rede reiniciada depois do sono): reabre noutra porta.
                    errors += 1;
                    std::thread::sleep(Duration::from_millis(200 * errors.min(10) as u64));
                    if errors >= 3
                        && let Ok(l) = TcpListener::bind("127.0.0.1:0")
                        && let Ok(addr) = l.local_addr()
                    {
                        listener = l;
                        port2.store(addr.port(), Ordering::Relaxed);
                        let _ = write_info(&root, addr.port());
                        errors = 0;
                    }
                }
            }
        }
    })?;
    Ok(port)
}

fn write_info(root: &Path, port: u16) -> std::io::Result<()> {
    std::fs::create_dir_all(root)?;
    let info = BridgeInfo { port, pid: std::process::id() };
    std::fs::write(root.join(INFO_FILE), serde_json::to_string_pretty(&info).unwrap_or_default())
}

pub fn read_info(root: &Path) -> Option<BridgeInfo> {
    serde_json::from_str(&std::fs::read_to_string(root.join(INFO_FILE)).ok()?).ok()
}

struct HttpRequest {
    method: String,
    path: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

impl HttpRequest {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers.iter().find(|(k, _)| k.eq_ignore_ascii_case(name)).map(|(_, v)| v.as_str())
    }
}

fn read_request(stream: &TcpStream) -> std::io::Result<HttpRequest> {
    let mut r = BufReader::new(stream);
    let mut line = String::new();
    r.read_line(&mut line)?;
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or_default().to_string();
    let path = parts.next().unwrap_or_default().to_string();
    let mut headers = Vec::new();
    loop {
        let mut h = String::new();
        if r.read_line(&mut h)? == 0 || h == "\r\n" || h == "\n" {
            break;
        }
        if headers.len() > 64 {
            return Err(std::io::Error::other("cabeçalhos demais"));
        }
        if let Some((k, v)) = h.split_once(':') {
            headers.push((k.trim().to_string(), v.trim().to_string()));
        }
    }
    let len: usize = headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case("content-length"))
        .and_then(|(_, v)| v.parse().ok())
        .unwrap_or(0);
    if len > MAX_BODY {
        return Err(std::io::Error::other("corpo grande demais"));
    }
    let mut body = vec![0u8; len];
    r.read_exact(&mut body)?;
    Ok(HttpRequest { method, path, headers, body })
}

fn write_response(mut stream: &TcpStream, res: &Response) {
    let reason = match res.status {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        404 => "Not Found",
        504 => "Gateway Timeout",
        _ => "Error",
    };
    let head = format!(
        "HTTP/1.1 {} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        res.status,
        res.body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(res.body.as_bytes());
    let _ = stream.flush();
}

fn handle_conn(stream: TcpStream, secret: &[u8], handler: &Handler) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let req = match read_request(&stream) {
        Ok(r) => r,
        Err(e) => return write_response(&stream, &Response::error(400, &e.to_string())),
    };
    // Navegadores mandam Origin: nenhuma página web pode falar com a ponte.
    if req.header("origin").is_some() {
        return write_response(&stream, &Response::error(401, "origem não permitida"));
    }
    if req.method == "GET" && req.path == "/v1/ping" {
        return write_response(&stream, &Response { status: 200, body: r#"{"ok":true}"#.into() });
    }
    if req.method != "POST" || req.path != "/v1/call" {
        return write_response(&stream, &Response::error(404, "rota desconhecida"));
    }
    let node = req.header("x-orch-node").unwrap_or_default().to_string();
    let tok = req.header("authorization").and_then(|v| v.strip_prefix("Bearer ")).unwrap_or_default();
    if node.is_empty() || !verify(secret, &node, tok) {
        return write_response(&stream, &Response::error(401, "token inválido"));
    }
    let body: CallBody = match serde_json::from_slice(&req.body) {
        Ok(b) => b,
        Err(e) => return write_response(&stream, &Response::error(400, &format!("JSON inválido: {e}"))),
    };
    let res = handler(Request { node, body });
    write_response(&stream, &res);
}

// ---------- cliente (usado pelo CLI `orch` e pelos testes) ----------

/// Faz um POST /v1/call. Devolve (status, corpo).
pub fn call(port: u16, node: &str, tok: &str, body: &CallBody, timeout: Duration) -> std::io::Result<(u16, String)> {
    let mut s = TcpStream::connect(("127.0.0.1", port))?;
    s.set_read_timeout(Some(timeout))?;
    let json = serde_json::to_string(body).map_err(std::io::Error::other)?;
    let head = format!(
        "POST /v1/call HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {tok}\r\nX-Orch-Node: {node}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        json.len()
    );
    s.write_all(head.as_bytes())?;
    s.write_all(json.as_bytes())?;
    let mut raw = Vec::new();
    s.read_to_end(&mut raw)?;
    let text = String::from_utf8_lossy(&raw);
    let (head, body) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
    let status = head.split_whitespace().nth(1).and_then(|c| c.parse().ok()).unwrap_or(0);
    Ok((status, body.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hmac_bate_com_o_vetor_da_rfc4231() {
        // RFC 4231, caso 2
        let mac = hmac_sha256(b"Jefe", b"what do ya want for nothing?");
        assert_eq!(hex(&mac), "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    }

    #[test]
    fn token_e_estavel_e_verifica() {
        let t = token(b"segredo", "no-1");
        assert_eq!(t, token(b"segredo", "no-1"));
        assert!(verify(b"segredo", "no-1", &t));
        assert!(!verify(b"segredo", "no-2", &t));
        assert!(!verify(b"outro", "no-1", &t));
        assert!(!verify(b"segredo", "no-1", "abc"));
    }

    #[test]
    fn segredo_persiste() {
        let dir = tempfile::tempdir().unwrap();
        let a = load_or_create_secret(dir.path()).unwrap();
        let b = load_or_create_secret(dir.path()).unwrap();
        assert_eq!(a, b);
        assert_eq!(a.len(), 64);
    }

    #[test]
    fn servidor_autentica_e_repassa() {
        let dir = tempfile::tempdir().unwrap();
        let secret = b"k".to_vec();
        let handler: Handler = Arc::new(|r: Request| Response {
            status: 200,
            body: serde_json::json!({ "ok": true, "text": format!("{}:{}", r.node, r.body.argv.join(" ")) }).to_string(),
        });
        let port = serve(dir.path().to_path_buf(), secret.clone(), handler).unwrap();
        let p = port.load(Ordering::Relaxed);
        assert_eq!(read_info(dir.path()).unwrap().port, p);

        let body = CallBody { argv: vec!["list".into()], stdin: None, timeout: None };
        let (st, out) = call(p, "n1", &token(&secret, "n1"), &body, Duration::from_secs(5)).unwrap();
        assert_eq!(st, 200);
        assert!(out.contains("n1:list"), "{out}");

        let (st, _) = call(p, "n1", &token(&secret, "n2"), &body, Duration::from_secs(5)).unwrap();
        assert_eq!(st, 401);
    }
}
