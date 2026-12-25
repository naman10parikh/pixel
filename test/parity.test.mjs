// test/parity.test.mjs: what a person can do with the CLI, an agent can do over MCP.
// A verb with no matching tool must be listed below with a reason. A new verb with neither fails.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const CLI = join(DIST, "cli.js");
const SERVER = join(DIST, "mcp-server.js");
const skip = existsSync(CLI) && existsSync(SERVER) ? false : "dist not built, run `pnpm build` first";

// CLI verbs with no MCP tool, and why.
const CLI_ONLY = {
  migrate: "runs codemods that rewrite a whole app in place",
  cockpit: "starts a local server for a person to look at",
  logs: "an agent can run `pixel logs --json`",
};

function cliVerbs() {
  const r = spawnSync(process.execPath, [CLI, "--help"], { encoding: "utf8" });
  assert.equal(r.status, 0, "pixel --help must exit 0");
  const list = r.stdout.split(/^Commands:$/m)[1] ?? "";
  return [...list.matchAll(/^ {2}([a-z][a-z-]*)/gm)].map((m) => m[1]).filter((v) => v !== "help");
}

function mcpTools() {
  const input = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\n";
  const r = spawnSync(process.execPath, [SERVER], { encoding: "utf8", input, timeout: 30_000 });
  return JSON.parse(r.stdout.trim().split("\n")[0]).result.tools.map((t) => t.name);
}

test("every CLI verb has an MCP tool or a written reason, never both", { skip }, () => {
  const verbs = cliVerbs();
  const tools = mcpTools();
  assert.ok(verbs.includes("mock"), `could not read the verbs from --help, got: ${verbs.join(", ")}`);
  const missing = verbs.filter((v) => !tools.includes(`pixel_${v}`) && !CLI_ONLY[v]);
  assert.deepEqual(missing, [], "these verbs have no tool and no reason");
  const stale = Object.keys(CLI_ONLY).filter((v) => !verbs.includes(v) || tools.includes(`pixel_${v}`));
  assert.deepEqual(stale, [], "these exceptions are out of date, so remove them");
});
