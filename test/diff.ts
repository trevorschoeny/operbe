// diff: the conformance cases (two project folders -> exactly these changes) and the M3 contract.
// Run: node test/diff.ts [--update] (after build). --update rewrites changes.json; review the diff.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check, describe, diff, folderSource, read } from "../dist/index.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const update = process.argv.includes("--update");
const described = (root: string) => { const m = read(folderSource(root)); return describe(m, check(m)); };

const cases = join(repo, "conformance/diff");
for (const c of readdirSync(cases)) {
  const changes = diff(described(join(cases, c, "a")), described(join(cases, c, "b")));
  const text = JSON.stringify(changes, null, 2) + "\n", file = join(cases, c, "changes.json");
  if (update) { writeFileSync(file, text); continue; }
  assert.equal(text, readFileSync(file, "utf8"), `conformance diff ${c}`);

  // M3: every change names its record; an effect change carries before and after and is breaking.
  for (const ch of changes) assert.ok(ch.record, `${c}: ${ch.kind} names no record`);
  for (const ch of changes.filter((x) => x.kind === "operation.effect-changed")) {
    assert.equal(ch.level, "breaking");
    assert.ok(ch.before && ch.after && ch.before !== ch.after);
  }
}

// The core case holds what it was built to show.
const core = JSON.parse(readFileSync(join(cases, "core/changes.json"), "utf8")) as { kind: string; record: string; level: string; before?: unknown; after?: unknown }[];
const has = (kind: string, record: string, level: string) => assert.ok(core.some((x) => x.kind === kind && x.record === record && x.level === level), `${kind} ${record} ${level}`);
has("operation.effect-changed", "list-conversations", "breaking");
has("operation.removed", "set-conversation-title", "breaking");                 // a rename: removed ...
has("operation.added", "set-conversation-name", "info");                        // ... plus added
has("client-action.removed", "start-retitle", "breaking");
has("behavior.form-up", "B-0002", "warning");
has("behavior.section-changed", "B-0003", "info");                              // rough: never worse
has("coverage.worse", "B-0001", "warning");
has("profile.deviation-added", "profile", "breaking");
// A reworded deviation is matched by its leading backticked name: changed, at warning, never added.
const rw = JSON.parse(readFileSync(join(cases, "reworded/changes.json"), "utf8")) as typeof core;
assert.ok(rw.some((x) => x.kind === "profile.deviation-changed" && x.field === "Known deviations:`undo`" && x.level === "warning"));
assert.ok(!rw.some((x) => x.kind === "profile.deviation-added" && String(x.after).startsWith("`undo`")));
assert.ok(rw.some((x) => x.kind === "profile.deviation-added" && String(x.after).startsWith("Undo isn't")));  // no key: whole text
const declared = JSON.parse(readFileSync(join(cases, "declared/changes.json"), "utf8")) as typeof core;
assert.ok(declared.some((x) => x.kind === "operation.field-removed" && x.level === "breaking"));       // ranked by the declared rule
assert.ok(declared.some((x) => x.kind === "operation.field-unclassified" && x.level === "info"));      // no rule: reported anyway
assert.ok(declared.some((x) => x.kind === "coverage.worse" && x.record === "B-7" && x.level === "info"));  // rough

// The same description twice: no changes. Different formats: refused.
const ex = described(join(repo, "conformance/describe/example/project"));
assert.deepEqual(diff(ex, ex), []);
assert.throws(() => diff(ex, { ...ex, format: "operbe.description/2" }), /can't compare/);
console.log(update ? "diff: expected changes rewritten" : "diff: ok");
