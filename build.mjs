// Builds the encrypted Masters Planner page.
//   node build.mjs                 -> private/planner.html (readable, never published) + index.html (encrypted)
//   node build.mjs --test "pass"   -> also writes test/index.html locked with a throwaway passphrase (for checks)
// Needs private/source.html, private/cove.css, private/parts.html, private/cove.js and,
// for index.html, private/wrapped.json (created by: node set-passphrase.mjs).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { webcrypto as crypto, randomBytes } from "node:crypto";

const P = p => new URL(p, import.meta.url);
const read = p => readFileSync(P(p), "utf8");
const b64 = u8 => Buffer.from(u8).toString("base64");
const ITER = 600000;

/* ---------- 1. assemble the readable planner ---------- */
function assemble() {
  let s = read("private/source.html").replace(/\r\n/g, "\n");
  const css = read("private/cove.css") + "\n" + read("private/campus.css"), js = read("private/cove.js") + "\n" + read("private/campus.js"), parts = read("private/parts.html");
  const part = name => { const m = new RegExp(`<!--@@${name}-->([\\s\\S]*?)(?=<!--@@|$)`).exec(parts); if (!m) throw new Error("missing part " + name); return m[1]; };
  const swap = (label, find, repl) => {
    const isRe = find instanceof RegExp;
    const count = isRe ? (s.match(new RegExp(find.source, find.flags.includes("g") ? find.flags : find.flags + "g")) || []).length : s.split(find).length - 1;
    if (count !== 1) throw new Error(`patch "${label}" matched ${count} times (expected 1)`);
    s = s.replace(find, typeof repl === "function" ? repl : () => repl);
  };
  swap("head", /^<!doctype html>[\s\S]*?<body>/i,
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
    `<meta name="robots" content="noindex,nofollow"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` +
    `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=DM+Sans:opsz,wght@9..40,400;9..40,600;9..40,700;9..40,800&family=Caveat:wght@500;600&display=swap">` +
    `<style>:root{color-scheme:light}body{margin:0}img{max-width:100%}[hidden]{display:none!important}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}</style></head><body>`);
  swap("theme css", /<\/style>(\s*<div class="wrap">)/, (_m, rest) => css + "\n</style>" + rest);
  swap("top bar", '<header class="hd">', part("TOP") + '  <header class="hd">');
  swap("greeting", "<h1>Masters Planner</h1>", '<h1>Masters Planner</h1><p class="cv-hello" id="cvHello"></p>');
  swap("docs tab", 'id="t-writing">Writing &amp; Research</button>',
    'id="t-writing">Writing &amp; Research</button>\n    <button class="tab" role="tab" aria-selected="false" aria-controls="p-docs" id="t-docs">Documents</button>');
  swap("docs panel", "<!-- FUNDING -->", part("DOCS") + "  <!-- FUNDING -->");
  swap("overview grid", '<div class="facets" role="search">', part("OVERVIEW") + '\n    <div class="facets" role="search">');
  swap("cards button", '<button type="button" data-view="timeline">Timeline</button></div>',
    '<button type="button" data-view="timeline">Timeline</button><button type="button" data-view="cards">Cards</button></div>');
  swap("cards box", '<div id="tlView" class="tl-view" hidden></div>', '<div id="tlView" class="tl-view" hidden></div>\n    <div id="cvCards" class="cv-cards" hidden></div>');
  swap("overlays", /<script>\s*\(function \(\) \{/, m => part("OVERLAYS") + m);
  swap("task priority", '<select id="tk-r" aria-label="Linked programme"></select>',
    '<select id="tk-r" aria-label="Linked programme"></select>\n      <select id="tk-p" aria-label="Priority"><option>High</option><option selected>Medium</option><option>Low</option></select>');
  swap("task ics", '<button class="btn" type="button" id="tkSeed">Add suggested tasks</button>',
    '<button class="btn" type="button" id="tkSeed">Add suggested tasks</button>\n      <button class="btn" type="button" id="tkIcs">Add to calendar (.ics)</button>');
  swap("task chip", `'<span class="tt">'+esc(t.t)+(r?`, `'<span class="tt">'+esc(t.t)+(t.p?' <span class="prio prio-'+esc(t.p)+'">'+esc(t.p)+'</span>':'')+(r?`);
  swap("task edit", `'<button class="btn sm'+(tkArm===t.id?' danger':'')+'" type="button" data-tkx=`,
    `'<button class="btn sm" type="button" data-tke="'+esc(t.id)+'">Edit</button>'+'<button class="btn sm'+(tkArm===t.id?' danger':'')+'" type="button" data-tkx=`);
  swap("task save", `TASKS.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),t:t,due:$("#tk-d").value,row:$("#tk-r").value,done:false});`,
    `if(TK_EDIT){ TASKS.forEach(function(x){ if(x.id===TK_EDIT){ x.t=t; x.due=$("#tk-d").value; x.row=$("#tk-r").value; x.p=$("#tk-p").value; } }); TK_EDIT=null; $("#tkForm button[type=submit]").textContent="Add task"; } ` +
    `else TASKS.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),t:t,due:$("#tk-d").value,row:$("#tk-r").value,p:$("#tk-p").value,done:false});`);
  swap("cards toggle", `$("#tblWrap").hidden=F.view!=="table"; $("#tlView").hidden=F.view!=="timeline";`,
    `$("#tblWrap").hidden=F.view!=="table"; $("#tlView").hidden=F.view!=="timeline"; $("#cvCards").hidden=F.view!=="cards";`);
  swap("cards render", `if(F.view==="timeline"){ renderTimeline(list); return; }`, `if(F.view==="cards"){ cvRenderCards(list); return; } if(F.view==="timeline"){ renderTimeline(list); return; }`);
  swap("hec seed", "var GST={};", 'var GST={hec:{status:"Done"}};');
  swap("backup", "ambition:AMB}; }", "ambition:AMB,cove:CV,campus:CAMP}; }");
  swap("restore", "if(v.ambition&&Array.isArray(v.ambition.plans)){ AMB=v.ambition; ambStore.save(AMB); renderAmbition(); }",
    "if(v.ambition&&Array.isArray(v.ambition.plans)){ AMB=v.ambition; ambStore.save(AMB); renderAmbition(); }\n    if(v.cove&&typeof v.cove===\"object\"){ cvRestore(v.cove); }\n    if(v.campus&&typeof v.campus===\"object\"){ campRestore(v.campus); }");

  swap("campus drawer", "h+=classHTML(r);", "h+=cvUniHTML(r);h+=classHTML(r);");
  swap("campus apps button", String.raw`<td><div class="action-buttons"><button class="btn sm" type="button" data-edit="'+i+'">Edit</button>`, String.raw`<td><div class="action-buttons"><button class="btn sm" type="button" data-cvuni="'+i+'">Campus</button><button class="btn sm" type="button" data-edit="'+i+'">Edit</button>`);
  swap("campus app rowid", "APPS.push({program:r.name,", "APPS.push({rowId:r.id,program:r.name,");
  swap("campus app edit keeps rowid", "else APPS[editIdx]=a;", "else { a.rowId=APPS[editIdx].rowId; APPS[editIdx]=a; }");
  swap("campus export", "DLREF.save({filename:name,data:JSON.stringify(snapshot(),null,2)}).catch(function(){});",
    "campSnap(snapshot()).then(function(s){ return DLREF.save({filename:name,data:JSON.stringify(s,null,2)}); }).catch(function(){});");
  swap("cove js + boot", /\n  localLoad\(\); bootV2\(\); bootV3\(\);[^\n]*/, m => "\n" + js + m + " cvBoot(); campusBoot();");
  swap("downloads off claude", /\n    window\.claude\.use\("downloads"\)\.then\(function\(dl\)\{\n      if\(!dl\) return;/,
    `\n  }\n  {\n    (window.claude&&typeof window.claude.use==="function"?window.claude.use("downloads"):Promise.resolve(null)).then(function(dl){\n      dl=dl||DL_SHIM;`);
  return s;
}

/* ---------- 2. encrypt ---------- */
async function aesKey(raw) { return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]); }
async function encrypt(key, bytes) { const iv = randomBytes(12); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)); return { iv: b64(iv), ct: b64(ct) }; }
export async function kekFrom(pass, salt, iter = ITER) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export function contentKey() {
  if (!existsSync(P("private/content.key"))) writeFileSync(P("private/content.key"), b64(randomBytes(32)));
  return Buffer.from(read("private/content.key").trim(), "base64");
}
export async function wrapKey(pass) {
  const salt = randomBytes(16), kek = await kekFrom(pass, salt);
  return { salt: b64(salt), iter: ITER, ...(await encrypt(kek, contentKey())) };
}
async function lockedPage(html, wrapped) {
  const data = await encrypt(await aesKey(contentKey()), new TextEncoder().encode(html));
  const payload = JSON.stringify({ v: 1, wrap: wrapped, data });
  return read("loader.html").replace("/*@@PAYLOAD@@*/null", () => payload);
}
function assertNoLeak(page) {
  // words that must never appear readable in the published page; kept in the private folder
  const probes = existsSync(P("private/leak-probes.json")) ? JSON.parse(read("private/leak-probes.json")) : ["Masters Planner</h1>"];
  const visible = page.replace(/"[A-Za-z0-9+/=]{24,}"/g, '""');   // drop the base64 ciphertext before checking
  const hits = probes.filter(p => visible.includes(p));
  if (hits.length) throw new Error("encrypted page still contains readable text: " + hits.join(", "));
}

/* ---------- run ---------- */
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const html = assemble();
  writeFileSync(P("private/planner.html"), html);
  console.log("private/planner.html written (" + Math.round(html.length / 1024) + " KB, readable, never published)");
  const ti = process.argv.indexOf("--test");
  if (ti > 0) {
    const page = await lockedPage(html, await wrapKey(process.argv[ti + 1]));
    assertNoLeak(page); mkdirSync(P("test/"), { recursive: true }); writeFileSync(P("test/index.html"), page);
    console.log("test/index.html written with a throwaway passphrase");
  }
  if (existsSync(P("private/wrapped.json"))) {
    const page = await lockedPage(html, JSON.parse(read("private/wrapped.json")));
    assertNoLeak(page); writeFileSync(P("index.html"), page);
    console.log("index.html written (encrypted, safe to publish)");
  } else console.log("No passphrase set yet: run  node set-passphrase.mjs  to create index.html");
}
