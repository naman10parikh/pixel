// src/lib/one-run.ts — one `pixel mock` at a time in each output folder.
// Two at once would move each other's app/ aside, and the person's own app could end up under another name.
import { linkSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
/** Takes the folder. Returns the function that gives it back, or the process number of the run that still holds it. */
export function takeFolder(dir) {
    const lock = join(dir, ".pixel-mock.pid");
    const mine = `${lock}.${process.pid}`;
    writeFileSync(mine, String(process.pid)); // linked into place below, so nobody reads the lock half written
    try {
        for (;;) {
            try {
                linkSync(mine, lock);
                return () => rmSync(lock, { force: true });
            }
            catch (err) {
                if (err.code !== "EEXIST")
                    throw err;
            }
            const holder = Number(readFileSync(lock, "utf8"));
            if (isRunning(holder))
                return holder;
            rmSync(lock, { force: true }); // that run was stopped before it could give the folder back
        }
    }
    finally {
        rmSync(mine, { force: true });
    }
}
function isRunning(pid) {
    if (!Number.isInteger(pid) || pid <= 0)
        return false;
    try {
        process.kill(pid, 0); // sends nothing: it only asks whether the process is there
        return true;
    }
    catch (err) {
        return err.code === "EPERM"; // there, but another person's
    }
}
