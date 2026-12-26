// Runs a command while holding a lock shared by every git worktree, because they all use one
// test database. Usage: node scripts/with-lock.mjs <bin> [args...]
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const common = path.resolve(execFileSync("git", ["rev-parse", "--git-common-dir"], { encoding: "utf8" }).trim());
const lock = path.join(common, "test-db.lock");
const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
};
const deadline = Date.now() + 9 * 60_000;
let waiting = false;
for (;;) {
  try { writeFileSync(lock, String(process.pid), { flag: "wx" }); break; } catch (e) {
    if (e.code !== "EEXIST" && e.code !== "EPERM") throw e;
    let pid = 0;
    try { pid = Number(readFileSync(lock, "utf8")); } catch {}
    if (pid && !alive(pid)) { rmSync(lock, { force: true }); continue; }
    if (Date.now() > deadline) { console.error(`Test database still locked by process ${pid}`); process.exit(1); }
    if (!waiting) { console.error("Waiting for another worktree to finish with the test database..."); waiting = true; }
    await new Promise((r) => setTimeout(r, 500));
  }
}
const release = () => rmSync(lock, { force: true });
const [bin, ...args] = process.argv.slice(2);
// Run through `npm run`, which puts node_modules/.bin on PATH, including from a worktree.
const child = spawn(bin, [...args.map((a) => (/[\s"&|<>^()]/.test(a) ? JSON.stringify(a) : a))], { stdio: "inherit", shell: true });
child.on("exit", (code) => { release(); process.exit(code ?? 1); });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
