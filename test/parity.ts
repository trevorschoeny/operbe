// Parity: v1's check against operbe 0.2's check.py, on the example and on broken copies of it.
// For every rule the two share, both must report the same findings (order aside).
//
// check.py left the skill in v1; its output for every world is frozen in test/fixtures/parity-0.2.json.
// rc.3 renamed things (one word per concept: front ends, actions), so the worlds are built from
// test/fixtures/parity-example, the rc.2 example carried mechanically to rc.3's names, and 0.2's
// messages are read through WORDS below: the same findings, in rc.3's words. Rules new since 0.2
// are left out, and so is the rule rc.3 removed (not-carried: nothing is inferred from operations).
// Run: node test/parity.ts
import { cpSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check, folderSource, read } from "../dist/index.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const example = join(repo, "test/fixtures/parity-example");
const frozen: Record<string, string[]> = JSON.parse(readFileSync(join(repo, "test/fixtures/parity-0.2.json"), "utf8"));
const NEWER = new Set(["operbe/unknown-field", "operbe/comment-cuts-value", "operbe/header-line", "operbe/duplicate-key",
  "operbe/list-syntax", "operbe/quoted-value", "operbe/not-nfc", "operbe/duplicate-section", "operbe/no-profile",
  "operbe/version", "operbe/query-repeat", "operbe/undeclared-field", "operbe/declaration",
  "operbe/action-missing", "operbe/action-wider", "operbe/renamed", "operbe/groups"]);
// 0.2's words -> rc.3's, applied to each frozen line in order.
const WORDS: [RegExp, string][] = [
  [/^(\w+) client-actions\//, "$1 actions/"],
  [/ or a client action$/, " or an action"],
  [/which is not a UI in operbe\.md/, "which is not a front end or a group in operbe.md"],
  [/applies-to must be 'all' or a list of UIs/, "applies-to must be 'all', a group, or a list of front ends"],
  [/client action '([^']+)' is built, but (B-\d+) which it carries out has no coverage line/, "action '$1' is built, but $2, which describes it, has no coverage line"],
  [/client action '/, "action '"],
  [/a client action must name at least one behavior it carries out/, "an action must name at least one behavior that describes it"],
  [/a retired client action/, "a retired action"],
  [/is not a client action/, "is not an action"],
  [/missing header field 'uis'/, "missing header field 'front-ends'"],
  [/says 'client-actions: none', but this action carries it out/, "says 'actions: none', but this action names it"],
  [/client-actions (is empty|must be)/, "actions $1"],
  [/a show may send only queries/, "a show may call only queries"],
  [/a do must list at least one operation/, "a do must call at least one operation"],
  [/a prepare that lists (.*); make sure nobody else can see or is bound by what it sends/, "a prepare that calls $1; make sure nobody else can see or is bound by what it leaves"],
  [/no coverage file for this UI yet/, "no coverage file for this front end yet"],
];
const inRc3 = (l: string) => WORDS.reduce((x, [re, to]) => x.replace(re, to), l);
const label = (l: string) => l.replace(/^client-actions\//, "actions/");
const was = (l: string) => frozen[Object.keys(frozen).find((k) => label(k) === l) ?? ""];
const old = (l: string) => was(l)?.filter((x) => !x.startsWith("gap ?: ")).map(inRc3).sort();   // "?": not-carried
const now = (root: string) => check(read(folderSource(root))).filter((f) => !NEWER.has(f.rule) && f.message !== "this front end's coverage file has no lines yet")
  .map((f) => `${f.level} ${f.file}: ${f.message}`).sort();

let same = 0, differ = 0;
function compare(name: string, root: string) {
  const a = old(name), b = now(root);
  if (!a) { differ++; return console.log(`NO FROZEN OUTPUT for ${name}`); }
  if (JSON.stringify(a) === JSON.stringify(b)) return same++;
  differ++;
  console.log(`DIFFERS ${name}`);
  for (const x of a.filter((x) => !b.includes(x))) console.log(`  only check.py: ${x}`);
  for (const x of b.filter((x) => !a.includes(x))) console.log(`  only v1:       ${x}`);
}

compare("example", example);

// Broken copies: one file of the example, one edit each. An edit returns the broken text, or null to skip.
const edits: Record<string, (t: string) => string | null> = {
  "drop first header line": (t) => t.replace(/^---\n[^\n]*\n/, "---\n"),
  "drop last header line": (t) => t.replace(/\n[^\n]*\n---\n/, "\n---\n"),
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
  "client-actions none": (t) => (/^id: B-/m.test(t) ? t.replace(/^---\n/, "---\nactions: none\n") : null),   // 0.2's names for the worlds
  "show-because": (t) => t.replace(/^---\n/, "---\nshow-because: decided\n"),
  "local yes": (t) => t.replace(/^---\n/, "---\nlocal: yes\n"),
  "class show": (t) => t.replace(/^class: (do|prepare)$/m, "class: show"),
  "class do": (t) => t.replace(/^class: (show|prepare)$/m, "class: do"),
  "class prepare": (t) => t.replace(/^class: (show|do)$/m, "class: prepare"),
  "available-when empty": (t) => t.replace(/^available-when: .*$/m, "available-when:"),
  "drop first section": (t) => t.replace(/\n## [^\n]+\n[\s\S]*?(?=\n## |$)/, ""),
  "empty first section": (t) => t.replace(/(\n## [^\n]+\n)[\s\S]*?(?=\n## |$)/, "$1"),
  "extra section": (t) => t + "\n## Notes\nSomething.\n",
  "sections swapped": (t) => { const p = t.split(/(?=^## )/m); return p.length < 3 ? null : [p[0], p[2], p[1], ...p.slice(3)].join("\n"); },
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
  "profile empty client-actions": (t) => t.replace(/^actions: .*$/m, "actions:"),
  "profile same folder": (t) => t.replace(/^actions: .*$/m, "actions: behaviors"),
  "profile no client-actions": (t) => t.replace(/^actions: .*\n/m, ""),
  "profile declares mycelium": (t) => t.replace(/^---\n/, "---\narchitectures: [mycelium]\n"),
};

const fresh = () => { const d = mkdtempSync(join(tmpdir(), "operbe-parity-")); cpSync(example, d, { recursive: true }); return d; };
const files: string[] = [];
const walk = (rel = "") => { for (const f of readdirSync(join(example, rel), { withFileTypes: true })) f.isDirectory() ? walk(join(rel, f.name)) : f.name.endsWith(".md") && !/INDEX\.md$|^COVERAGE\.md$/.test(f.name) && files.push(join(rel, f.name)); };
walk();
let worlds = 0;
for (const f of files) for (const [name, edit] of Object.entries(edits)) {
  const text = readFileSync(join(example, f), "utf8"), broken = edit(text);
  if (broken === null || broken === text) continue;
  const d = fresh(); writeFileSync(join(d, f), broken); worlds++;
  compare(`${f}: ${name}`, d);
  rmSync(d, { recursive: true, force: true });
}
// Renamed files: the name and the file name disagree.
for (const f of files.filter((f) => /^(operations|actions|behaviors\/B-)/.test(f))) {
  const d = fresh(), to = f.replace(/([^/]+)\.md$/, (_m, s) => (s.startsWith("B-") ? "B-0777" : "renamed-thing") + ".md");
  renameSync(join(d, f), join(d, to)); worlds++;
  compare(`${f}: renamed`, d);
  rmSync(d, { recursive: true, force: true });
}
console.log(`parity: ${same} same, ${differ} differ (the example and ${worlds} broken worlds, against check.py's frozen output, in rc.3's words)`);
process.exit(differ ? 1 : 0);
