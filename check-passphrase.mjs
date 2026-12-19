// Tests a passphrase against the lock on this laptop, without opening the website.
// Run:  node check-passphrase.mjs
// The passphrase is shown as you type, so do it somewhere private, then clear the screen.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { webcrypto as crypto } from "node:crypto";

const w = JSON.parse(readFileSync(new URL("private/wrapped.json", import.meta.url), "utf8"));
const d = s => Buffer.from(s, "base64");
const rl = createInterface({ input: process.stdin, output: process.stdout });
const typed = await rl.question("Type the passphrase you think you set: ");
rl.close();

for (const [label, pass] of [["exactly as typed", typed], ["without spaces at the ends", typed.trim()]]) {
  try {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const kek = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: d(w.salt), iterations: w.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: d(w.iv) }, kek, d(w.ct));
    console.log(`\nMATCH: that passphrase (${label}) opens the lock. Length ${pass.length} characters.`);
    const notes = [];
    if (pass !== pass.trim()) notes.push("it has a SPACE at the start or end, which you must also type on the website");
    if (/[^\x20-\x7e]/.test(pass)) notes.push("it has non-English or special characters (accents, curly quotes and so on), which can type differently in a browser");
    if (/[A-Z]/.test(pass)) notes.push("it has capital letters, so check Caps Lock");
    console.log(notes.length ? "Heads up: " + notes.join("; ") + "." : "No hidden characters: just plain letters, numbers and symbols.");
    console.log("If the website still refuses it, tell me, because then the problem is the page and not the passphrase.");
    process.exit(0);
  } catch { /* try the next variant */ }
}
console.log(`\nNO MATCH: that is not the passphrase that was set (you typed ${typed.length} characters).`);
console.log("Set a new one with:  node set-passphrase.mjs --show   (it shows what you type, so you can see exactly what is saved).");
process.exit(1);
