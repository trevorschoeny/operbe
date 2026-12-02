// Chugg Spec onto operbe 1: one reviewed, mechanical edit. Run it on a Spec checkout:
//   node migrations/chugg/rename.ts <spec root>
// It works from operbe 0.2 or from rc.2 (Spec 31dd908 and later), and running it again changes
// nothing. It changes headers only, line by line, so every comment and alignment stays as written,
// and moves one folder (step 6).
//
// Step 1 (rc.2):
//   1. operbe.md says `operbe: 1`, and lists `chugg` under `architectures` (older Specs had no
//      such line, and a prefixed field needs its architecture declared).
//   2. Chugg's unprefixed fields take the `chugg.` prefix: on operations blocks, expands-to,
//      offline, done-at, approve, tells and rooms; on behaviors kind and ribbon (C3, Trevor).
//   3. Quotes come off header values (`chugg.op: "*.copy"` -> `chugg.op: *.copy`); the v1
//      grammar has none, and a quoted name would never match the graph's.
//   4. `approve: yes, to widen` becomes `chugg.approve: yes  # only to widen` (C4).
//   5. chugg/architecture.md is written from the draft beside this script, if Spec has none yet:
//      once Chugg edits its declaration, running this again must not undo that.
// Step 2 (rc.3: one word per concept, inside and out):
//   6. The folder client-actions/ becomes actions/, and the profile's `client-actions:` line
//      becomes `actions: actions`.
//   7. `uis:` becomes `front-ends:`, followed by the group of front ends with a screen:
//      `groups:` / `  screens: [phone, desktop, web]` (the same front ends: all of Chugg's have one).
//   8. A behavior's `client-actions: none` becomes `actions: none`.
// Running it twice changes nothing the second time. It never touches section text.
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = process.argv[2];
if (!root) { console.error("usage: node rename.ts <spec root>"); process.exit(2); }
const RENAME: Record<string, string[]> = {
  operations: ["blocks", "expands-to", "offline", "done-at", "approve", "tells", "rooms"],
  behaviors: ["kind", "ribbon"],
};
const tally: Record<string, number> = {};
const count = (what: string) => { tally[what] = (tally[what] ?? 0) + 1; };

// Edit each header line of a file with `edit`; the rest of the file is left byte for byte. A file
// whose header isn't closed by a second `---` is left alone (its prose would read as header lines),
// and so is one starting with a byte-order mark; both are counted, for a person to look at.
function editHeader(path: string, edit: (line: string) => string) {
  const text = readFileSync(path, "utf8");
  if (text.startsWith("\uFEFF")) { count("skipped: starts with a byte-order mark"); return; }
  const lines = text.split("\n");
  if (lines[0].replace(/\r$/, "") !== "---") return;
  const end = lines.findIndex((l, i) => i > 0 && l.replace(/\r$/, "") === "---");
  if (end < 0) { count("skipped: header not closed by ---"); return; }
  for (let i = 1; i < end; i++) lines[i] = edit(lines[i]);
  const out = lines.join("\n");
  if (out !== text) writeFileSync(path, out);
}
const unquote = (line: string) => {
  // key: "value"  /  key: ["a", "b"]   (any comment after stays)
  const m = line.match(/^([a-z0-9.-]+:\s*)(.*?)(\s+#\s.*|\s+#)?(\r?)$/);
  if (!m) return line;
  const [, key, value, comment = "", cr] = m;
  const bare = value.replace(/"([^",]*)"/g, "$1");
  if (bare === value) return line;
  count("quotes removed");
  return key + bare + comment + cr;
};

editHeader(join(root, "operbe.md"), (l) => (/^operbe: *0\.2\b/.test(l) ? (count("profile version"), l.replace(/^operbe: *0\.2/, "operbe: 1")) : l));
{
  // `architectures:` must name chugg: add it to the list, or add the line after the front ends.
  const p = join(root, "operbe.md"), text = readFileSync(p, "utf8");
  const header = text.slice(0, text.indexOf("\n---", 3));
  const line = header.match(/^architectures: *\[([^\]]*)\]/m);
  if (!line) {
    const out = text.replace(/^((?:uis|front-ends):.*)$/m, "$1\narchitectures: [chugg]");
    if (out === text) count("profile: no front-ends line to add architectures after; add it by hand");
    else { writeFileSync(p, out); count("profile architectures added"); }
  }
  else if (!line[1].split(",").map((x) => x.trim()).includes("chugg")) {
    writeFileSync(p, text.replace(line[0], `architectures: [${[...line[1].split(",").map((x) => x.trim()).filter(Boolean), "chugg"].join(", ")}]`)); count("profile architectures: chugg added");
  }
}
for (const [dir, fields] of Object.entries(RENAME)) {
  const re = new RegExp(`^(${fields.join("|")}):`);
  for (const f of readdirSync(join(root, dir)).filter((f) => f.endsWith(".md"))) editHeader(join(root, dir, f), (l) => {
    if (l.startsWith("approve: yes, to widen")) { count("approve: yes, to widen"); l = l.replace("approve: yes, to widen", "approve: yes  # only to widen"); }
    const m = l.match(re);
    if (m) { count(`${dir}: ${m[1]}`); l = "chugg." + l; }
    return unquote(l);
  });
}
// Step 2. The folder first, so the rest reads one place whatever state the Spec is in.
const actions = join(root, "actions"), old = join(root, "client-actions");
if (existsSync(old) && !existsSync(actions)) { renameSync(old, actions); count("folder client-actions/ -> actions/"); }
else if (existsSync(old)) count("both client-actions/ and actions/ exist; merge them by hand");
editHeader(join(root, "operbe.md"), (l) => {
  if (/^client-actions:/.test(l)) { count("profile: client-actions -> actions"); return l.replace(/^client-actions: *client-actions\b/, "actions: actions").replace(/^client-actions:/, "actions:"); }
  if (/^uis:/.test(l)) {
    count("profile: uis -> front-ends, with groups: screens");
    const list = l.replace(/^uis:/, "front-ends:");
    return /^front-ends: *\[phone, desktop, web\]/.test(list) ? `${list}\ngroups:\n  screens: [phone, desktop, web]` : list;
  }
  return l;
});
for (const f of readdirSync(join(root, "behaviors")).filter((f) => f.endsWith(".md"))) editHeader(join(root, "behaviors", f), (l) => {
  if (!/^client-actions: *none\b/.test(l)) return l;
  count("behaviors: client-actions: none -> actions: none");
  return l.replace(/^client-actions:( *)none/, (_m, sp) => `actions:${sp}${" ".repeat("client-".length)}none`);
});
if (existsSync(actions)) for (const f of readdirSync(actions).filter((f) => f.endsWith(".md"))) editHeader(join(actions, f), unquote);
const decl = join(root, "chugg/architecture.md"), wrote = !existsSync(decl);
if (wrote) copyFileSync(join(dirname(fileURLToPath(import.meta.url)), "architecture.md"), decl);
for (const [k, n] of Object.entries(tally).sort()) console.log(`${String(n).padStart(4)}  ${k}`);
console.log(wrote ? "wrote chugg/architecture.md" : "kept chugg/architecture.md as it is");
