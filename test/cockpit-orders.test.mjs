// test/cockpit-orders.test.mjs: only the cockpit's own page and the programs of this Mac may use the server.
// Every mix of method, path, Host, Origin and Sec-Fetch-Site goes to the real server, run from a copy in a temp folder.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { Agent, request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

async function freePort() {
  const s = createServer().listen(0, "127.0.0.1");
  await once(s, "listening");
  const { port } = s.address();
  s.close();
  await once(s, "close");
  return port;
}

/** Start a copy of the server whose run log names one mockup. send() resolves with the answer (fetch cannot set Host). */
async function cockpit(t) {
  const repo = mkdtempSync(join(tmpdir(), "pixel-cockpit-"));
  for (const d of [join("src", "cockpit", "public"), "logs"]) mkdirSync(join(repo, d), { recursive: true });
  copyFileSync(join(REPO, "src", "cockpit", "server.mjs"), join(repo, "src", "cockpit", "server.mjs"));
  writeFileSync(join(repo, "src", "cockpit", "public", "index.html"), "the page");
  const mockup = join(repo, "mockup.html");
  writeFileSync(mockup, "<h1>draft</h1>");
  writeFileSync(join(repo, "logs", "runs.jsonl"), JSON.stringify({ cmd: "mock", step: "emit", mockup_path: mockup }));
  const port = await freePort();
  const child = spawn(process.execPath, [join(repo, "src", "cockpit", "server.mjs")], {
    env: { ...process.env, PIXEL_COCKPIT_PORT: String(port) },
    stdio: ["ignore", "pipe", "ignore"],
  });
  const agent = new Agent({ keepAlive: true });
  t.after(() => {
    agent.destroy();
    child.kill("SIGKILL");
    rmSync(repo, { recursive: true, force: true });
  });
  await once(child.stdout, "data");
  const send = (method, path, headers) =>
    new Promise((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, method, path, headers, agent }, (res) => {
        res.resume().on("end", () => resolve(res));
      });
      req.on("error", reject).end();
    });
  return { port, mockup, send };
}

test("another name or another site gets 403, and every other request is served", { timeout: 60_000 }, async (t) => {
  const { port, send } = await cockpit(t);
  const own = [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`, "localhost"];
  const foreign = ["evil.example", `evil.example:${port}`, `localhost.evil.example:${port}`, "127.0.0.1.evil.example"];
  const asks = ["GET /", "HEAD /", "POST /", "GET /api/status", "DELETE /api/status", "POST /api/ask"];
  for (const Host of [...own, ...foreign]) {
    const ownOrigin = `http://${Host}`;
    for (const origin of [undefined, ownOrigin, `https://${Host}`, "http://localhost:1", "https://evil.example", "null"]) {
      for (const site of [undefined, "none", "same-origin", "same-site", "cross-site"]) {
        const headers = { Host, ...(origin && { Origin: origin }), ...(site && { "Sec-Fetch-Site": site }) };
        const ownPage = [undefined, ownOrigin].includes(origin) && [undefined, "none", "same-origin"].includes(site);
        for (const ask of asks) {
          const opensPage = ask === "GET /" || ask === "HEAD /"; // the page itself may be opened from a link anywhere
          const res = await send(...ask.split(" "), headers);
          const asked = `${ask} ${JSON.stringify(headers)} got ${res.statusCode}`;
          assert.equal(res.statusCode !== 403, own.includes(Host) && (ownPage || opensPage), asked);
          assert.equal(res.headers["access-control-allow-origin"], undefined, asked);
        }
      }
    }
  }
});

test("a mockup is served in a sandbox that runs no script", { timeout: 30_000 }, async (t) => {
  const { port, mockup, send } = await cockpit(t);
  const res = await send("GET", `/api/mockup?path=${encodeURIComponent(mockup)}`, { Host: `localhost:${port}` });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-security-policy"] ?? "", /^sandbox(?!.*allow-scripts)/);
});
