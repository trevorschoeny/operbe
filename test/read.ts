// The header grammar and its traps, each a finding on the right line. Run: node test/read.ts (after build).
import assert from "node:assert/strict";
import { check, counts, parseRecord, read, summary, type Source } from "../dist/index.js";

const parse = (header: string) => parseRecord(`---\n${header}\n---\n\n## Sentence\nHi.\n`, "operations/x.md", "operation");
const rules = (header: string) => parse(header).findings.map((f) => `${f.line} ${f.rule}`);

// The plain grammar.
const { rec } = parse("name: send-thing   # a comment\nlist: [a, b ,c]\nempty: []\nblank:\n\nprose: holds: colons, and commas");
assert.deepEqual(Object.fromEntries(Object.entries(rec.fields).map(([k, f]) => [k, f.value])),
  { name: "send-thing", list: ["a", "b", "c"], empty: [], blank: "", prose: "holds: colons, and commas" });
assert.equal(rec.fields.list.line, 3);
assert.deepEqual(rec.sections, [{ title: "Sentence", line: 10, text: "Hi." }]);
assert.equal(parse("a: 1").findings.length, 0);

// The traps.
assert.deepEqual(rules("a: 1\na: 2"), ["3 operbe/duplicate-key"]);
assert.deepEqual(rules("a: see #12"), ["2 operbe/comment-cuts-value"]);
assert.deepEqual(rules("a: [x, y # z]"), ["2 operbe/list-syntax"]);            // the comment cut the list's end
assert.deepEqual(rules("a: [x, , y]"), ["2 operbe/list-syntax"]);
assert.deepEqual(rules('a: "*.copy"'), ["2 operbe/quoted-value"]);
assert.deepEqual(rules('a: ["x, y"]'), ["2 operbe/quoted-value"]);
assert.deepEqual(rules("  a: 1\n# note\nNot: 1\nnothing"), ["2 operbe/header-line", "3 operbe/header-line", "4 operbe/header-line", "5 operbe/header-line"]);
assert.deepEqual(rules("a: Café"), ["2 operbe/not-nfc"]);
assert.deepEqual(parseRecord("---\na: 1\n---\n## S\nx\n## S\ny\n", "f.md", "operation").findings.map((f) => `${f.line} ${f.rule}`), ["6 operbe/duplicate-section"]);
assert.equal(parseRecord("no header", "f.md", "operation").rec.readable, false);
assert.equal(parseRecord("---\r\na: 1\r\n---\r\n", "f.md", "operation").rec.fields.a.value, "1");   // CRLF reads as LF

// A project in memory: read never throws, and the summary counts statuses.
const mem = (files: Record<string, string>): Source => ({
  read: (p) => files[p] ?? null,
  list: (d) => { const names = Object.keys(files).filter((p) => p.startsWith(d + "/") && !p.slice(d.length + 1).includes("/")).map((p) => p.slice(d.length + 1)).sort(); return names.length ? names : null; },
});
assert.deepEqual(check(read(mem({}))).map((f) => f.rule), ["operbe/no-profile"]);
const m = read(mem({
  "operbe.md": "---\noperbe: 1\noperations: operations\nbehaviors: behaviors\nuis: []\naprove: yes\nchugg.op: x\n---\n## Decisions\n## Known deviations\n",
  "operations/send-thing.md": "---\nname: send-thing\nclass: query\n---\n",
  "behaviors/B-1.md": "---\nid: B-1\nname: One\nstatus: rough\nform: 1\napplies-to: all\noperations: [send-thing]\n---\n## Statement\nS.\n## Examples\n- a\n## Changes\n- form 1\n",
}));
const f = check(m);
assert.deepEqual(f.map((x) => `${x.file}:${x.line} ${x.rule}`), ["operbe.md:6 operbe/unknown-field", "operbe.md:7 operbe/undeclared-architecture"]);
assert.equal(summary(counts(m, f)), "2 errors · 0 gaps · behaviors 0/1 firm");
console.log("read: ok");
