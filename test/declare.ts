// Architecture declarations and reconcile. Run: node test/declare.ts (after build).
import assert from "node:assert/strict";
import { check, read, reconcile } from "../dist/index.js";
import { mem } from "./mem.ts";

const op = (name: string, cls: string, extra = "") =>
  `---\nname: ${name}\nclass: ${cls}\nneeds: nothing\nsafe-to-repeat: yes\ntaken-back-by: nothing\nrisk: ${cls === "query" ? "reads" : "changes"}\nmany-at-once: none\n${extra}---\n## Sentence\nS.\n## Holds only if\nAlways.\n`;
const beh = (id: string, status: string, extra = "") =>
  `---\nid: ${id}\nname: N${id}\nstatus: ${status}\nform: 1\napplies-to: all\noperations: []\n${extra}---\n## Statement\nS.\n## Examples\n- a\n- b\n## Changes\n- form 1\n`;
const profile = "---\noperbe: 1\noperations: operations\nbehaviors: behaviors\nfront-ends: []\narchitectures: [acme, loose]\n---\n## Decisions\n## Known deviations\n";
const declaration = `---
architecture: acme
format: 1
---

## Fields

| field | on | required | values |
|---|---|---|---|
| acme.op | operation | no | |
| acme.rooms | operation | yes | |
| acme.approve | operation | when class is change | [yes, no] |
| acme.tells | operation | when class is [change, signal] | |
| acme.kind | behavior | yes | [view, act] |
| acme.ribbon | behavior | when acme.kind is act | |
| acme.bad | widget | yes | |

## Diff rules

| field | change | level |
|---|---|---|
| acme.approve | changed | breaking |
| acme.ghost | removed | warning |
`;
const files = {
  "operbe.md": profile,
  "acme/architecture.md": declaration,
  "operations/look-thing.md": op("look-thing", "query", "acme.rooms: all\n"),
  "operations/send-thing.md": op("send-thing", "change", "acme.rooms: all\nacme.approve: maybe\nacme.tells: them\nacme.op: [thing.send, thing.push]\n"),
  "operations/ping-thing.md": op("ping-thing", "signal", "acme.rooms: all\nacme.typo: x\nloose.anything: goes\n"),
  "behaviors/B-1.md": beh("B-1", "firm", "acme.kind: act\n"),
  "behaviors/B-2.md": beh("B-2", "rough", "acme.kind: act\n"),
};
const m = read(mem(files));
const arch = m.architectures[0];
assert.equal(m.architectures.length, 1);                                 // `loose` has no file: hands-off
assert.deepEqual(arch.fields.map((f) => f.field), ["acme.op", "acme.rooms", "acme.approve", "acme.tells", "acme.kind", "acme.ribbon"]);
assert.deepEqual(arch.fields[3].required, { when: "class", is: ["change", "signal"] });
assert.deepEqual(arch.diffRules.map((r) => `${r.field} ${r.change} ${r.level}`), ["acme.approve changed breaking"]);

const got = check(m).map((f) => `${f.level} ${f.rule} ${f.record ?? f.file}${f.field ? " " + f.field : ""}`).sort();
assert.deepEqual(got, [
  "error acme/field-missing B-1 acme.ribbon",                            // firm: an error
  "error acme/field-missing ping-thing acme.tells",                      // when class is [change, signal]
  "error acme/field-value send-thing acme.approve",                      // 'maybe' isn't [yes, no]
  "error operbe/declaration acme/architecture.md",                       // on: widget
  "error operbe/declaration acme/architecture.md",                       // a diff rule for an undeclared field
  "error operbe/undeclared-field ping-thing acme.typo",                  // declared prefix, undeclared field
  "gap acme/field-missing B-2 acme.ribbon",                              // rough: a gap
].sort());

// reconcile, via a mapping field: claims, unlisted code names, unbuilt records.
const via = reconcile(m, { kind: "operation", via: "acme.op", names: ["thing.send", "look-thing", "stray.op"] })
  .map((f) => `${f.level} ${f.rule} ${f.record ?? f.file}${f.line ? ":" + f.line : ""}`).sort();
assert.deepEqual(via, [
  "error operbe/reconcile-absent send-thing:12",                         // claims thing.push, which the code lacks
  "error operbe/reconcile-unlisted operations",                          // stray.op crosses, unlisted
  "gap operbe/reconcile-unbuilt ping-thing",                             // nothing in the code for it
].sort());

// M2: without `via`, names match record names directly (a route cell.toml names `send-thing`).
const direct = reconcile(m, { kind: "operation", names: ["send-thing", "look-thing", "ping-thing"] });
assert.deepEqual(direct, []);
assert.deepEqual(reconcile(m, { kind: "operation", names: ["send-thing", "POST /notes"] }).map((f) => f.rule).sort(),
  ["operbe/reconcile-unbuilt", "operbe/reconcile-unbuilt", "operbe/reconcile-unlisted"]);
assert.match(reconcile(m, { kind: "operation", names: ["POST /notes"] }).find((f) => f.level === "error")!.message, /'POST \/notes' is in the code/);
assert.throws(() => reconcile(m, { kind: "action", names: [] }), /needs `frontEnd`/);
console.log("declare: ok");
