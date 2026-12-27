// A slow line for the screen tests: every host answers from a server on this machine that
// sends no more bytes than the line carries, shared by all that is on its way, a piece at a
// time. What the app sees of a picture's first bytes, of one that is given up half way, or of
// twenty that are asked for at once is then what it sees on such a line.
//
//   const line = await slowLine({ mbps: 2, rtt: 60, answer: net.route });
//   const app = await open({ context: line.context, through: line.through, route: line.route, … });
//   line.start();  // until then everything is there at once
//   line.asked     // [{ at, end, url, size, sent, part }], in ms since start()
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createSecureServer } from "node:http2";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const PIECE = 2048;
/** The server needs a moment for an answer that it has to put together. */
const THINKS_MS = { api: 200, file: 20 };

function certificate() {
  const dir = mkdtempSync(join(tmpdir(), "line-"));
  try {
    const [key, cert] = [join(dir, "key.pem"), join(dir, "cert.pem")];
    execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", key, "-out", cert, "-days", "2", "-subj", "/CN=slow line"], { stdio: "ignore" });
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function slowLine({ mbps, rtt = 60, answer }) {
  const perMs = (mbps * 1e6) / 8 / 1000;
  const asked = [];
  let since = null;

  // ---- everything that is on its way takes turns ----
  let sending = [];
  let busy = false;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  async function pump() {
    if (busy) return;
    busy = true;
    let due = performance.now();
    while (sending.length > 0) {
      const job = sending.shift();
      if (job.gone()) {
        job.done(false);
        continue;
      }
      const n = Math.min(PIECE, job.left);
      due += n / perMs;
      const wait = due - performance.now();
      if (wait > 3) await pause(wait);
      job.send(n);
      job.left -= n;
      if (job.left > 0) sending.push(job);
      else job.done(true);
    }
    busy = false;
  }
  const carry = (size, send, gone) =>
    new Promise((done) => {
      if (size <= 0) return done(true);
      sending.push({ left: size, send, gone, done });
      void pump();
    });

  /** Asks `answer` and lets the line carry what it says. `write(bytes)` for each piece. */
  async function serve(req, { head, write, end, gone = () => false }) {
    const from = performance.now();
    const res = (await answer(req)) ?? { status: 404 };
    const body = Buffer.from(res.body ?? "");
    const text = /json|text|javascript/.test(res.contentType ?? "application/json");
    const most = /bytes=0-(\d+)/.exec(req.headers?.range ?? "")?.[1];
    const bytes = most ? body.subarray(0, Number(most) + 1) : body;
    // Text travels packed.
    const size = 200 + (text ? gzipSync(bytes).length : bytes.length);
    const it = { at: Math.round(from - since), url: req.url, size, sent: 0, part: !!most, resource: req.resource };
    asked.push(it);
    await pause(rtt + (text ? THINKS_MS.api : THINKS_MS.file) - (performance.now() - from));
    if (gone()) return;
    head(res);
    let at = 0;
    const whole = await carry(size, (n) => {
      it.sent += n;
      const next = Math.min(bytes.length, Math.round((it.sent / size) * bytes.length));
      if (next > at) write(bytes.subarray(at, next));
      at = next;
    }, gone);
    it.end = Math.round(performance.now() - since);
    if (whole) end();
    else it.gone = true;
  }

  const server = createSecureServer({ ...certificate(), allowHTTP1: true }, (request, response) => {
    const chunks = [];
    request.on("data", (c) => chunks.push(c));
    request.on("end", () => {
      let left = false;
      response.stream?.on("close", () => (left = true));
      request.on("aborted", () => (left = true));
      const headers = { ...request.headers };
      const url = `https://${headers[":authority"] ?? headers.host}${request.url}`;
      const allow = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (request.method === "OPTIONS") {
        response.writeHead(204, allow);
        return response.end();
      }
      serve(
        { url, method: request.method, headers, body: chunks.length ? Buffer.concat(chunks).toString("utf8") : undefined },
        {
          head: (r) => response.writeHead(r.status ?? 200, { ...allow, "content-type": r.contentType ?? "application/json" }),
          write: (bytes) => response.write(bytes),
          end: () => response.end(),
          gone: () => left,
        },
      ).catch(() => response.stream?.destroy());
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  // The way there for every host: a proxy whose tunnels all end at that server.
  const door = createServer((_, response) => response.writeHead(502).end());
  door.on("connect", (_, socket, first) => {
    const inside = connect(server.address().port, "127.0.0.1", () => {
      socket.write("HTTP/1.1 200 OK\r\n\r\n");
      if (first.length) inside.write(first);
      socket.pipe(inside).pipe(socket);
    });
    for (const [one, other] of [[socket, inside], [inside, socket]]) one.on("error", () => other.destroy()).on("close", () => other.destroy());
  });
  await new Promise((r) => door.listen(0, "127.0.0.1", r));
  return {
    context: { ignoreHTTPSErrors: true, proxy: { server: `http://127.0.0.1:${door.address().port}`, bypass: "127.0.0.1,localhost" } },
    asked,
    start: () => {
      since = performance.now();
    },
    /** What the webview itself asks for goes over the line. */
    through: (req) => since != null && new URL(req.url).hostname !== "harborpic.localhost" && !req.rust,
    /** So does what the Rust side asks for, which hands it over in one piece. */
    route: async (req) => {
      if (since == null) return answer(req);
      const parts = [];
      let res = null;
      await serve(req, { head: (r) => (res = r), write: (b) => parts.push(b), end: () => {} });
      return res && { ...res, body: Buffer.concat(parts) };
    },
    stop: () => {
      door.close();
      server.close();
    },
  };
}
