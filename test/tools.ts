// operbe index and operbe new. Run: node test/tools.ts (after build).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { body, check, digestOf, folderSource, read, renderIndex } from "../dist/index.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const example = join(repo, "conformance/describe/example/project");
const op = (...a: string[]) => spawnSync(process.execPath, [join(repo, "dist/cli.js"), ...a], { encoding: "utf8" });

// index: every table that operbe 0.2's check.py --write committed, unchanged (frozen in test/fixtures).
const printed = renderIndex(read(folderSource(example)));
const fixtures = join(repo, "test/fixtures/legacy-index");
for (const f of readdirSync(fixtures)) {
  const table = readFileSync(join(fixtures, f), "utf8").replace(/^<!--.*-->\n\n/, "");
  assert.ok(printed.includes(table), `index is missing ${f}:\n${table}`);
}
assert.equal(op("index", example).stdout, printed);

// new: the next id, the folder the profile names, a file with nothing wrong in its grammar or name.
const tmp = mkdtempSync(join(tmpdir(), "operbe-new-"));
try {
  cpSync(example, tmp, { recursive: true });
  assert.equal(op("new", "behavior", "Pin a conversation", tmp).stdout.trim(), join(tmp, "behaviors/B-0006.md"));
  assert.equal(op("new", "operation", "pin-conversation", tmp).status, 0);
  assert.equal(op("new", "client-action", "pin-conversation", tmp).status, 0);
  const findings = check(read(folderSource(tmp))).filter((f) => /B-0006|pin-conversation/.test(f.file));
  // What's left is the content a person writes: empty sections, a class, the facts. Nothing about form.
  const content = new Set(["operbe/section-missing", "operbe/class", "operbe/behaviors-empty", "operbe/safe-to-repeat", "operbe/risk"]);
  assert.deepEqual(findings.filter((f) => !content.has(f.rule)), []);
  assert.equal(op("new", "behavior", "Pin a conversation", tmp).status, 2);          // the same name twice
  assert.equal(op("new", "operation", "pin-conversation", tmp).status, 2);           // the file exists
  assert.equal(op("new", "operation", "Pin", tmp).status, 2);                        // not a name
  assert.equal(op("new", "widget", "x-y", tmp).status, 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
// The skill's example: no generated files, and the same project as the conformance example.
const skillExample = join(repo, "skills/operbe/example");
for (const f of ["behaviors/INDEX.md", "behaviors/COVERAGE.md", "client-actions/INDEX.md"]) assert.ok(!existsSync(join(skillExample, f)), `${f} is generated; operbe index prints it`);
assert.equal(digestOf(body(read(folderSource(skillExample)))), readFileSync(join(repo, "conformance/describe/example/digest"), "utf8").trim());
// --help and -h print the usage and exit 0, alone and on every command.
for (const a of [["--help"], ["-h"], ...["check", "describe", "diff", "reconcile", "index", "new", "schema"].flatMap((c) => [[c, "--help"], [c, "-h"]])]) {
  const r = op(...a);
  assert.equal(r.status, 0, a.join(" ")); assert.match(r.stdout, /^usage: operbe/); assert.equal(r.stderr, "");
}
console.log("tools: ok");
