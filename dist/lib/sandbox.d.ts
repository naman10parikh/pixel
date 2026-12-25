import type { GateResult } from "./logger.js";
export interface SandboxAuditResult {
    readonly steps: GateResult[];
    readonly coldStartMs: number;
    readonly rc: number;
}
/** Collect uploadable files under `root`, skipping heavy/derived dirs. `max` counts source files, not images, fonts or wasm. */
export declare function collectSource(root: string, max?: number): {
    path: string;
    data: string | ArrayBuffer;
}[];
/** Wrap `cmd` so the marker carries its own exit code; without pipefail `$?` is the exit code of `tail`. */
export declare function wrapCommand(cmd: string): string;
/**
 * Boot an E2B sandbox, upload `dir`'s source, run install+build+impeccable inside, return results.
 * Degrades to a SKIP-shaped result (rc 0, steps=null) on missing key / SDK / network — never a fake
 * PASS. An in-envelope OOM is recorded honestly (pass=false with the cause), not swallowed.
 */
export declare function auditInSandbox(dir: string): Promise<SandboxAuditResult>;
