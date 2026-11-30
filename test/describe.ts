// describe: conformance bytes, path independence, the schema. Run: node test/describe.ts [--update]
// (after build). --update rewrites the expected bytes; review the diff before committing it.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { body, bodyBytes, check, describe, digestOf, folderSource, jcs, read, VERSION } from "../dist/index.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const update = process.argv.includes("--update");
const bytesOf = (root: string) => bodyBytes(body(read(folderSource(root))));

// JCS: keys by UTF-16 code units, no whitespace, JSON.stringify's strings.
assert.equal(jcs({ z: 1, "é": [true, "a\"\n"], a: { y: 2, b: [] } }), '{"a":{"b":[],"y":2},"z":1,"é":[true,"a\\"\\n"]}');
assert.equal(jcs({ "\u{1F600}": 1, "￿": 2 }), '{"\u{1F600}":1,"￿":2}');   // a surrogate pair sorts before U+FFFF
assert.throws(() => jcs(1.5));
assert.equal(VERSION, JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version);

// Conformance: each case's project gives exactly its body bytes and digest.
const cases = join(repo, "conformance/describe");
for (const c of readdirSync(cases)) {
  const project = join(cases, c, "project"), got = bytesOf(project), digest = digestOf(body(read(folderSource(project))));
  if (update) { writeFileSync(join(cases, c, "body.json"), got); writeFileSync(join(cases, c, "digest"), digest + "\n"); continue; }
  assert.equal(got, readFileSync(join(cases, c, "body.json"), "utf8"), `conformance ${c}: body bytes`);
  assert.equal(digest, readFileSync(join(cases, c, "digest"), "utf8").trim(), `conformance ${c}: digest`);
}

// The same files from different paths give the same bytes; so do the same files with CRLF endings.
const example = join(cases, "example", "project");
const tmp = mkdtempSync(join(tmpdir(), "operbe-describe-"));
try {
  const a = join(tmp, "a"), b = join(tmp, "another place", "Ünïcode copy");
  cpSync(example, a, { recursive: true }); cpSync(example, b, { recursive: true });
  const crlf = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true, recursive: true }))
    if (e.isFile()) { const p = join(e.parentPath, e.name); writeFileSync(p, readFileSync(p, "utf8").replace(/\n/g, "\r\n")); } };
  crlf(b);
  assert.equal(bytesOf(a), bytesOf(example));
  assert.equal(bytesOf(b), bytesOf(example));
} finally { rmSync(tmp, { recursive: true, force: true }); }

// Every description fits the schema (ajv, a test-only dependency).
const Ajv2020 = createRequire(import.meta.url)("ajv/dist/2020").default;
const validate = new Ajv2020({ allErrors: true, allowUnionTypes: true }).compile(JSON.parse(readFileSync(join(repo, "schema/description.schema.json"), "utf8")));
for (const root of [...readdirSync(cases).map((c) => join(cases, c, "project")), join(repo, "skills/operbe/example"), ...process.argv.slice(2).filter((a) => !a.startsWith("--"))]) {
  const m = read(folderSource(root)), d = describe(m, check(m));
  assert.ok(validate(JSON.parse(JSON.stringify(d))), `${root}: ${JSON.stringify(validate.errors, null, 1)}`);
}
// ...and the schema does reject: an unknown body key, a bad digest, a float.
const good = (() => { const m = read(folderSource(example)); return JSON.parse(JSON.stringify(describe(m, check(m)))); })();
for (const bad of [{ ...good, body: { ...good.body, extra: {} } }, { ...good, digest: "sha256:xyz" }, { ...good, body: { ...good.body, behaviors: { "B-1": { form: 1.5 } } } }])
  assert.equal(validate(bad), false);
console.log(update ? "describe: expected bytes rewritten" : "describe: ok");
