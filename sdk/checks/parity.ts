// Parity: the SDK's check against check.py, on real projects and on broken copies of them.
// Both must print the same findings (the order may differ). Run: node sdk/checks/parity.ts [more project roots]
//
// The broken copies are made by mutating one record at a time in the example project: a header
// line removed, a value made wrong, a section dropped or moved, a file renamed, and so on. Each
// mutation is a world of its own, made fresh in a temporary folder.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, renameSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const py = join(repo, "skills/operbe/scripts/check.py"), cli = join(repo, "sdk/cli.ts");
const example = join(repo, "skills/operbe/example");

const run = (cmd: string, args: string[]) => { const r = spawnSync(cmd, args, { encoding: "utf8" }); return { code: r.status, lines: (r.stdout + r.stderr).split("\n").filter(Boolean) }; };
// The findings, as a sorted list; the summary line counts records, which both do the same way only for readable files.
const findings = (l: string[]) => l.filter((x) => x.startsWith("  gap:") || x.startsWith("  ERROR:") || x === "ok" || /error\(s\)$/.test(x)).sort();

let pass = 0, fail = 0;
function compare(label: string, root: string, write = false) {
  const extra = write ? ["--write"] : [];
  const a = run("python3", [py, root, ...extra]), b = run("node", ["--disable-warning=ExperimentalWarning", cli, root, ...extra]);
  const fa = findings(a.lines), fb = findings(b.lines);
  const same = a.code === b.code && JSON.stringify(fa) === JSON.stringify(fb);
  if (same) { pass++; return; }
  fail++;
  console.log(`DIFFERS ${label}`);
  for (const x of fa.filter((x) => !fb.includes(x))) console.log(`  only check.py: ${x}`);
  for (const x of fb.filter((x) => !fa.includes(x))) console.log(`  only sdk:      ${x}`);
  if (a.code !== b.code) console.log(`  exit codes: check.py ${a.code}, sdk ${b.code}`);
}

// --write must produce the same files.
function compareWrite(label: string, src: string) {
  const one = fresh(src), two = fresh(src);
  run("python3", [py, one, "--write"]); run("node", ["--disable-warning=ExperimentalWarning", cli, two, "--write"]);
  const gen = ["behaviors/INDEX.md", "behaviors/COVERAGE.md", "client-actions/INDEX.md"];
  for (const g of gen) {
    const x = existsSync(join(one, g)) ? readFileSync(join(one, g), "utf8") : null, y = existsSync(join(two, g)) ? readFileSync(join(two, g), "utf8") : null;
    if (x === y) pass++; else { fail++; console.log(`DIFFERS ${label} --write ${g}`); }
  }
}

const fresh = (src: string) => { const d = mkdtempSync(join(tmpdir(), "operbe-parity-")); cpSync(src, d, { recursive: true }); return d; };

// Real projects.
const projects = [example, ...process.argv.slice(2)];
for (const p of projects) { compare(p, p); compareWrite(p, p); }

// Mutations of one file each. Each takes the file's text and gives the broken text (or null: skip).
const edits: Record<string, (t: string) => string | null> = {
  "drop first header line": (t) => t.replace(/^---\n[^\n]*\n/, "---\n"),
  "drop last header line": (t) => t.replace(/\n[^\n]*\n---\n/, "\n---\n"),
  "no header": (t) => t.replace(/^---\n[\s\S]*?\n---\n/, ""),
  "class wrong": (t) => t.replace(/^class: \w+/m, "class: maybe"),
  "status wrong": (t) => t.replace(/^status: \w+/m, "status: done"),
  "status retired": (t) => t.replace(/^status: \w+/m, "status: retired"),
  "status firm": (t) => t.replace(/^status: \w+/m, "status: firm"),
  "form zero": (t) => t.replace(/^form: \d+/m, "form: 0"),
  "form text": (t) => t.replace(/^form: \d+/m, "form: two"),
  "risk wrong": (t) => t.replace(/^risk: \S+/m, "risk: big"),
  "risk reads": (t) => t.replace(/^risk: \S+/m, "risk: reads"),
  "safe-to-repeat maybe": (t) => t.replace(/^safe-to-repeat: \w+/m, "safe-to-repeat: maybe"),
  "taken-back-by ghost": (t) => t.replace(/^taken-back-by: .*$/m, "taken-back-by: unmake-ghost"),
  "named-because odd": (t) => t.replace(/^named-because:.*$/m, "named-because: whim"),
  "many-at-once odd": (t) => t.replace(/^many-at-once: \S+/m, "many-at-once: some"),
  "operations not a list": (t) => t.replace(/^operations: \[.*\]$/m, "operations: archive-conversation"),
  "operations ghost": (t) => t.replace(/^operations: \[(.*)\]$/m, (_m, x) => `operations: [${x ? x + ", " : ""}fly-away]`),
  "behaviors ghost": (t) => t.replace(/^behaviors: \[.*\]$/m, "behaviors: [B-9999]"),
  "behaviors empty": (t) => t.replace(/^behaviors: \[.*\]$/m, "behaviors: []"),
  "applies-to ghost ui": (t) => t.replace(/^applies-to: .*$/m, "applies-to: [watch]"),
  "applies-to phone": (t) => t.replace(/^applies-to: .*$/m, "applies-to: [phone]"),
  "replaced-by set": (t) => t.replace(/^replaced-by:.*$/m, "replaced-by: B-0001"),
  "client-actions none": (t) => /^id: B-/m.test(t) ? t.replace(/^---\n/, "---\nclient-actions: none\n") : null,
  "show-because": (t) => t.replace(/^---\n/, "---\nshow-because: decided\n"),
  "local yes": (t) => t.replace(/^---\n/, "---\nlocal: yes\n"),
  "class show": (t) => t.replace(/^class: (do|prepare)$/m, "class: show"),
  "class do": (t) => t.replace(/^class: (show|prepare)$/m, "class: do"),
  "class prepare": (t) => t.replace(/^class: (show|do)$/m, "class: prepare"),
  "available-when empty": (t) => t.replace(/^available-when: .*$/m, "available-when:"),
  "drop first section": (t) => t.replace(/\n## [^\n]+\n[\s\S]*?(?=\n## |$)/, ""),
  "empty first section": (t) => t.replace(/(\n## [^\n]+\n)[\s\S]*?(?=\n## |$)/, "$1"),
  "extra section": (t) => t + "\n## Notes\nSomething.\n",
  "sections swapped": (t) => { const parts = t.split(/(?=^## )/m); return parts.length < 3 ? null : [parts[0], parts[2], parts[1], ...parts.slice(3)].join("\n"); },
  "one example": (t) => t.replace(/(## Examples\n- [^\n]*\n)(- [^\n]*\n?)+/, "$1"),
  "hidden input": (t) => t.replace(/^(## Sentence\n.*)$/m, "$1 {extra}"),
  "stated input": (t) => t.replace(/^## Inputs\n/m, "## Inputs\n- ghost: nobody.\n"),
  "odd result": (t) => t.replace(/^## Result\n/m, "## Result\n- maybe: who knows.\n"),
  "no done": (t) => t.replace(/^- done:/m, "- started:"),
  "bad name": (t) => t.replace(/^name: [a-z-]+$/m, "name: Archive"),
  "duplicate name": (t) => t.replace(/^name: .*$/m, "name: Conversation list"),
  "coverage bad value": (t) => t.replace(/\| honours \|/, "| great |"),
  "coverage no note": (t) => t.replace(/\| (differs|limited|not-here) \|([^|]*)\|[^|\n]*\|/, "| $1 |$2| |"),
  "coverage newer form": (t) => t.replace(/\| honours \| 1 \|/, "| honours | 9 |"),
  "coverage old form": (t) => t.replace(/\| honours \| 1 \|/, "| honours | 0 |"),
  "coverage ghost": (t) => t + "| B-0999 | honours | 1 | |\n",
  "coverage twice": (t) => { const l = t.split("\n").find((x) => /^\| B-\d+/.test(x)); return l ? t + l + "\n" : null; },
  "coverage short": (t) => t.replace(/^(\| B-\d+ \| \w[\w-]* )\|.*$/m, "$1|"),
  "coverage differs": (t) => t.replace(/\| honours \| 1 \| *\|/, "| differs | 1 | slower |"),
  "profile no decisions": (t) => t.replace(/## Decisions/, "## Choices"),
  "profile ghost folder": (t) => t.replace(/^operations: operations/m, "operations: ops"),
  "profile empty client-actions": (t) => t.replace(/^client-actions: .*$/m, "client-actions:"),
  "profile same folder": (t) => t.replace(/^client-actions: .*$/m, "client-actions: behaviors"),
  "profile no client-actions": (t) => t.replace(/^client-actions: .*\n/m, ""),
  "profile declares mycelium": (t) => t.replace(/^---\n/, "---\narchitectures: [mycelium]\n"),
};
// Not compared: a file with no header. check.py goes on to report every field of the empty
// header as missing (and reports the file twice); the SDK reports only that it has no header.
const skip = new Set(["no header"]);

const files: string[] = [];
const walk = (d: string, rel = "") => { for (const f of readdirSync(join(d, rel), { withFileTypes: true })) f.isDirectory() ? walk(d, join(rel, f.name)) : f.name.endsWith(".md") && !f.name.endsWith("INDEX.md") && f.name !== "COVERAGE.md" && files.push(join(rel, f.name)); };
walk(example);
let worlds = 0;
for (const f of files) for (const [name, edit] of Object.entries(edits)) {
  if (skip.has(name)) continue;
  const text = readFileSync(join(example, f), "utf8"), broken = edit(text);
  if (broken === null || broken === text) continue;
  const d = fresh(example); writeFileSync(join(d, f), broken); worlds++;
  compare(`${f}: ${name}`, d);
  rmSync(d, { recursive: true, force: true });
}
// Renamed files: name and file name disagree.
for (const f of files.filter((f) => /^(operations|client-actions|behaviors\/B-)/.test(f))) {
  const d = fresh(example), to = f.replace(/([^/]+)\.md$/, (_m, s) => (s.startsWith("B-") ? "B-0777" : "renamed-thing") + ".md");
  renameSync(join(d, f), join(d, to)); worlds++;
  compare(`${f}: renamed`, d);
  rmSync(d, { recursive: true, force: true });
}

console.log(`parity: ${pass} same, ${fail} differ (${projects.length} project(s), ${worlds} broken worlds)`);
process.exit(fail ? 1 : 0);
