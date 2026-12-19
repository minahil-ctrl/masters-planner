// Sets (or changes) the passphrase that unlocks the Masters Planner, then rebuilds index.html.
// Run:  node set-passphrase.mjs     (type the passphrase twice; nothing is shown while you type)
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { wrapKey } from "./build.mjs";

import { createInterface } from "node:readline/promises";
const SHOW = process.argv.includes("--show");   // visible typing: what you see is exactly what is saved

function ask(q) {
  if (SHOW) { const rl = createInterface({ input: process.stdin, output: process.stdout }); return rl.question(q).then(v => { rl.close(); return v; }); }
  return new Promise(res => {
    process.stdout.write(q);
    const stdin = process.stdin; let buf = "";
    stdin.setRawMode && stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
    const on = ch => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { stdin.setRawMode && stdin.setRawMode(false); stdin.pause(); stdin.removeListener("data", on); process.stdout.write("\n"); return res(buf); }
        if (c === "\u0003") { process.stdout.write("\nCancelled.\n"); process.exit(1); }
        if (c === "\u007f" || c === "\b") { if (buf.length) { buf = buf.slice(0, -1); process.stdout.write("\b \b"); } continue; }
        buf += c; process.stdout.write("•");
      }
    };
    stdin.on("data", on);
  });
}

const a = await ask("New passphrase (at least 10 characters): ");
if (a.length < 10) { console.log("Too short. Use at least 10 characters; a short sentence works well."); process.exit(1); }
const b = await ask("Type it again: ");
if (a !== b) { console.log("The two passphrases don't match. Nothing was changed."); process.exit(1); }
writeFileSync(new URL("private/wrapped.json", import.meta.url), JSON.stringify(await wrapKey(a)));
console.log("Passphrase set. Rebuilding…");
execFileSync(process.execPath, [fileURLToPath(new URL("build.mjs", import.meta.url))], { stdio: "inherit" });
console.log("\nDone. Write the passphrase down somewhere safe: without it the planner cannot be opened.");
