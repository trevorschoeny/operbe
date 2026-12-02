// One case per finding of Chugg Lead's review of 1.0.0-rc.1 (fixed in rc.2), on the example
// project in memory. Run: node test/review.ts (after build).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check, describe, diff, digestOf, folderSource, parseDescription, read, reconcile, type Change } from "../dist/index.js";
import { mem } from "./mem.ts";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(repo, "conformance/describe/example/project");
// The example's files, path -> text; each case edits a fresh copy.
const files = (): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (pre: string) => { for (const f of readdirSync(join(base, pre))) { const p = pre ? `${pre}/${f}` : f; if (statSync(join(base, p)).isDirectory()) walk(p); else out[p] = readFileSync(join(base, p), "utf8"); } };
  walk("");
  return out;
};
const edit = (fs: Record<string, string>, p: string, f: (t: string) => string) => { const t = fs[p] ?? "", n = f(t); assert.notEqual(n, t, `no edit to ${p}`); fs[p] = n; return fs; };
const D = (fs: Record<string, string>) => { const m = read(mem(fs)); return describe(m, check(m)); };
const kinds = (cs: Change[]) => cs.map((c) => `${c.level} ${c.kind} ${c.record}${c.field ? ` ${c.field}` : ""}`);
const has = (cs: Change[], line: string) => assert.ok(kinds(cs).includes(line), `expected '${line}' in:\n${kinds(cs).join("\n")}`);
const fails = (cs: Change[]) => cs.some((c) => c.level === "breaking");      // what --fail-on breaking tests
const archDecl = (lvl: string, extra = "") => `---\narchitecture: acme\nformat: 1\n---\n\n## Fields\n| field | on | required | values |\n|---|---|---|---|\n| acme.door | operation | no | |\n${extra}\n## Diff rules\n| field | change | level |\n|---|---|---|\n| acme.door | changed | ${lvl} |\n`;
const withArch = (fs: Record<string, string>, decl: string) => {
  edit(fs, "operbe.md", (t) => t.replace("front-ends: [phone, desktop, mcp]", "front-ends: [phone, desktop, mcp]\narchitectures: [acme]"));
  fs["acme/architecture.md"] = decl;
  return fs;
};

// 1. Keys from a file never reach Object's prototype: `constructor.*`, `prototype.*`, a record,
// a section and a front end named after one, through read -> check -> describe -> diff.
{
  const fs = files();
  edit(fs, "behaviors/B-0001.md", (t) => t.replace("form: 1\n", "form: 1\nconstructor.keys: x\nconstructor.assign: y\nprototype.x: z\nconstructor: q\n"));
  edit(fs, "operbe.md", (t) => t.replace("front-ends: [phone, desktop, mcp]", "front-ends: [phone, desktop, mcp, __proto__, constructor]") + "\n## __proto__\nA section.\n## constructor\nAnother.\n");
  fs["operations/constructor.md"] = "---\nname: constructor\nclass: query\n---\n";
  fs["operations/__proto__.md"] = "---\nname: __proto__\nclass: query\n---\n";
  fs["behaviors/coverage/__proto__.md"] = "| B-0001 | honours | 1 | |\n";
  const m = read(mem(fs)), f = check(m);
  assert.ok(f.some((x) => x.rule === "operbe/undeclared-architecture" && x.field === "constructor.keys"));
  assert.ok(f.some((x) => x.rule === "operbe/unknown-field" && x.field === "constructor"), "a field named constructor is unknown, not a duplicate");
  assert.ok(!f.some((x) => x.rule === "operbe/duplicate-key"));
  const d = describe(m, f), b = d.body as any;
  assert.equal(typeof Object.keys, "function"); assert.equal(typeof Object.assign, "function");
  assert.deepEqual(Object.keys(b.behaviors["B-0001"].ext).sort(), ["constructor", "prototype"]);
  assert.ok(Object.hasOwn(b.operations, "constructor") && Object.hasOwn(b.operations, "__proto__"), "records named like Object's properties are kept");
  assert.ok(Object.hasOwn(b.coverage, "__proto__"));
  const back = parseDescription(JSON.stringify(d));                         // through a file and back
  assert.equal(back.digest, d.digest);
  const cs = diff(D(files()), back);
  has(cs, "info operation.added constructor"); has(cs, "info operation.added __proto__");
  has(cs, "info profile.section-changed profile section:__proto__"); has(cs, "info profile.front-end-added profile constructor");
  assert.deepEqual(diff(back, back), []);
}

// 2. A change can't loosen the rule that judges it: classified by the old side's rules, and the
// loosening is itself breaking when the rule was.
{
  const door = (lvl: string, v: string) => withArch(edit(files(), "operations/archive-conversation.md", (t) => t.replace("class: change", `class: change\nacme.door: ${v}`)), archDecl(lvl));
  const cs = diff(D(door("breaking", "front")), D(door("info", "back")));
  has(cs, "breaking operation.field-changed archive-conversation acme.door");
  has(cs, "breaking architecture.loosened acme acme.door");
  assert.ok(fails(cs));
  // A warning lowered is a warning; a rule removed counts as lowered; a required field relaxed or
  // a values list widened is a warning; tightening is only recorded.
  const lowered = diff(D(door("warning", "front")), D(door("info", "front")));
  has(lowered, "warning architecture.loosened acme acme.door");
  const req = (r: string, vs: string) => withArch(files(), archDecl("info", `| acme.kind | operation | ${r} | ${vs} |\n`));
  has(diff(D(req("yes", "[a]")), D(req("no", "[a, b]"))), "warning architecture.loosened acme acme.kind");
  assert.ok(!diff(D(req("no", "[a, b]")), D(req("yes", "[a]"))).some((c) => c.kind === "architecture.loosened"));
  // A rule that only the new side has doesn't judge this change.
  const rd = (lvl: string | null, v: string) => withArch(edit(files(), "operations/archive-conversation.md", (t) => t.replace("class: change", `class: change\nacme.door: ${v}`)), lvl ? archDecl(lvl) : archDecl("info").replace(/\| acme.door \| changed.*\n/, ""));
  has(diff(D(rd(null, "front")), D(rd("breaking", "back"))), "info operation.field-unclassified archive-conversation acme.door");
}

// 3. firm -> rough: the demotion is a warning and the other changes keep their level.
{
  const fs = edit(files(), "behaviors/B-0001.md", (t) => t.replace("status: firm", "status: rough").replace("operations: [archive-conversation, unarchive-conversation, list-conversations]", "operations: [archive-conversation]"));
  edit(fs, "behaviors/coverage/phone.md", (t) => t.split("\n").filter((l) => !l.includes("B-0001")).join("\n"));
  const cs = diff(D(files()), D(fs));
  has(cs, "warning behavior.demoted B-0001 status");
  has(cs, "warning behavior.field-changed B-0001 operations");
  has(cs, "warning coverage.worse B-0001 phone");
  // rough -> firm: the old side was rough, so it is info.
  assert.ok(diff(D(fs), D(files())).filter((c) => c.record === "B-0001").every((c) => c.level === "info"));
}

// 4. The digest never changes silently: digests differ => at least one change that isn't about
// findings, on every conformance pair and on mutations of every part of a description.
{
  const bodyChanges = (cs: Change[]) => cs.filter((c) => !c.kind.startsWith("finding."));
  const pairs: [string, ReturnType<typeof D>, ReturnType<typeof D>][] = [];
  const described = (root: string) => { const m = read(folderSource(root)); return describe(m, check(m)); };
  for (const c of readdirSync(join(repo, "conformance/diff"))) pairs.push([c, described(join(repo, "conformance/diff", c, "a")), described(join(repo, "conformance/diff", c, "b"))]);
  const mutations: Record<string, [(fs: Record<string, string>) => unknown, string]> = {
    "profile section": [(fs) => edit(fs, "operbe.md", (t) => t + "\n## Notes\nN.\n"), "profile.section-changed"],
    "profile field": [(fs) => edit(fs, "operbe.md", (t) => t.replace("operbe: 1", "operbe: 2")), "profile.field-changed"],
    "profile ext": [(fs) => edit(fs, "operbe.md", (t) => t.replace("operbe: 1", "operbe: 1\nchugg.home: x")), "profile.field-changed"],
    "front ends reordered": [(fs) => edit(fs, "operbe.md", (t) => t.replace("[phone, desktop, mcp]", "[desktop, phone, mcp]")), "description.changed"],
    "sections reordered": [(fs) => edit(fs, "behaviors/B-0001.md", (t) => t.replace(/(## Appears when\n[^\n]*\n\n)(## Usable when\n[^\n]*\n\n)/, "$2$1")), "description.changed"],
    "coverage note": [(fs) => edit(fs, "behaviors/coverage/phone.md", (t) => t.replace("| B-0001 | honours | 1 | |", "| B-0001 | honours | 1 | n |")), "coverage.changed"],
    "coverage file gone": [(fs) => { delete fs["behaviors/coverage/desktop.md"]; }, "coverage.worse"],
    "empty coverage file": [(fs) => { fs["behaviors/coverage/desktop.md"] = "# nothing yet\n"; }, "coverage.worse"],
    "effect": [(fs) => edit(fs, "operations/list-conversations.md", (t) => t.replace("class: query", "class: change")), "operation.effect-changed"],
    "actions dropped": [(fs) => { edit(fs, "operbe.md", (t) => t.replace("actions: actions\n", "")); }, "action.removed"],
    "architecture": [(fs) => withArch(fs, archDecl("info")), "profile.field-changed"],
  };
  const a = D(files());
  for (const [name, [mutate]] of Object.entries(mutations)) { const fs = files(); mutate(fs); pairs.push([name, a, D(fs)]); }
  for (const [name, x, y] of pairs) {
    const cs = bodyChanges(diff(x, y));
    assert.equal(x.digest !== y.digest, cs.length > 0, `${name}: digests ${x.digest === y.digest ? "equal" : "differ"}, ${cs.length} changes`);
    const want = mutations[name]?.[1];
    if (want) assert.ok(cs.some((c) => c.kind === want), `${name}: expected ${want}, got\n${kinds(cs).join("\n")}`);
    if (!want || want !== "description.changed") assert.ok(!cs.some((c) => c.kind === "description.changed"), `${name}: fell through to the catch-all`);
  }
}

// 5. A description read back is checked: digest recomputed, format, findings; key order is not a change.
{
  const d = D(files());
  const rev = (v: any): any => (Array.isArray(v) ? v.map(rev) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, rev(x)])) : v);
  const reordered = parseDescription(JSON.stringify({ ...d, body: rev(d.body) }));
  assert.deepEqual(diff(d, reordered), []);
  const tampered = JSON.parse(JSON.stringify(d)); tampered.body.operations["archive-conversation"].risk = "reads";
  assert.throws(() => parseDescription(JSON.stringify(tampered)), /body hashes to/);
  assert.throws(() => parseDescription(JSON.stringify({ ...d, format: "operbe.description/2" })), /this build reads/);
  assert.throws(() => parseDescription(JSON.stringify({ ...d, findings: undefined })), /no findings/);
  assert.throws(() => parseDescription(JSON.stringify({ ...d, body: { ...d.body, x: 1.5 } })), /can't be hashed/);
  assert.throws(() => parseDescription("{"), /not JSON/);
}

// 7. A form too big to be a safe integer is a check error, and describe keeps it as text.
{
  const fs = edit(files(), "behaviors/B-0001.md", (t) => t.replace("form: 1", "form: 99999999999999999999"));
  edit(fs, "behaviors/coverage/phone.md", (t) => t.replace("| B-0002 | honours | 1 |", "| B-0002 | honours | 99999999999999999999 |"));
  const m = read(mem(fs)), f = check(m);
  assert.ok(f.some((x) => x.rule === "operbe/form" && x.record === "B-0001"));
  assert.ok(f.some((x) => x.rule === "operbe/coverage-form" && x.record === "B-0002"));
  const b = describe(m, f).body as any;
  assert.equal(b.behaviors["B-0001"].form, "99999999999999999999");
}

// 8. A deviation is a bullet with its continuation lines; several with one name are numbered.
{
  const dev = (text: string) => D(edit(files(), "operbe.md", (t) => t.replace("## Known deviations", `## Known deviations\n${text}`)));
  const wrapped = diff(dev("- `foo` does X, which the method\n  doesn't allow yet."), dev("- `foo` does X, which the method\n  does not allow yet."));
  assert.deepEqual(kinds(wrapped.filter((c) => c.kind.startsWith("profile."))), ["warning profile.deviation-changed profile Known deviations:`foo`"]);
  const second = diff(dev("- `foo` does X."), dev("- `foo` does X.\n- `foo` also does Y."));
  assert.deepEqual(kinds(second.filter((c) => c.kind.startsWith("profile."))), ["breaking profile.deviation-added profile Known deviations"]);
}

// 9. A risk removed or unknown is a warning; a behavior's applies-to or operations changing is too.
{
  const cs = diff(D(files()), D(edit(files(), "operations/archive-conversation.md", (t) => t.replace(/^risk:.*\n/m, ""))));
  has(cs, "warning operation.field-changed archive-conversation risk");
  const odd = diff(D(files()), D(edit(files(), "operations/archive-conversation.md", (t) => t.replace("risk: changes", "risk: explodes"))));
  has(odd, "warning operation.field-changed archive-conversation risk");
  has(diff(D(files()), D(edit(files(), "behaviors/B-0001.md", (t) => t.replace("applies-to: all", "applies-to: [phone]")))), "warning behavior.field-changed B-0001 applies-to");
}

// 10. A byte-order mark is not content; a profile can't make operbe read outside its root.
{
  const fs = files();
  for (const p of Object.keys(fs)) fs[p] = "﻿" + fs[p];
  assert.equal(D(fs).digest, D(files()).digest);
  for (const [field, bad] of [["operations", "../elsewhere"], ["behaviors", "/etc"], ["front-ends", "[phone, ../../x]"], ["architectures", "[../x]"]] as const) {
    const t = edit(files(), "operbe.md", (t) => (t.includes(`${field}:`) ? t.replace(new RegExp(`^${field}:.*$`, "m"), `${field}: ${bad}`) : t.replace("front-ends:", `${field}: ${bad}\nfront-ends:`)));
    const reads: string[] = [];
    const src = mem(t), spy = { read: (p: string) => (reads.push(p), src.read(p)), list: (d: string) => (reads.push(d), src.list(d)) };
    const f = check(read(spy));
    assert.ok(f.some((x) => x.rule === "operbe/path" && x.field === field), `${field}: ${bad}`);
    assert.ok(!reads.some((p) => p.includes("..") || p.startsWith("/")), `${field}: read ${reads.filter((p) => p.includes(".."))}`);
  }
}

// 12. A record with a via field answers only for the names it lists, not its own name too.
{
  const m = read(mem({ ...files(), "operations/archive-conversation.md": files()["operations/archive-conversation.md"].replace("class: change", "class: change\nacme.op: room.archive") }));
  const f = reconcile(m, { kind: "operation", via: "acme.op", names: ["archive-conversation", "room.archive", "list-conversations", "set-conversation-title", "unarchive-conversation"] });
  assert.ok(f.some((x) => x.rule === "operbe/reconcile-unlisted" && x.message.includes("'archive-conversation'")));
}

// 13. Small things: a heading in a code fence, an escaped pipe, a `when` field nobody has, a row
// declared twice, a duplicate key's message carrying no line number.
{
  const fs = edit(files(), "behaviors/B-0001.md", (t) => t.replace("## Undo\n", "## Undo\n```\n## Not a heading\n```\n"));
  edit(fs, "behaviors/coverage/phone.md", (t) => t.replace("| B-0002 | honours | 1 | |", "| B-0002 | limited | 1 | a \\| b |"));
  edit(fs, "behaviors/B-0003.md", (t) => t.replace("status:", "name: again\nstatus:"));
  withArch(fs, archDecl("info", "| acme.kind | operation | when acme.nope is x | |\n| acme.door | operation | no | |\n"));
  const m = read(mem(fs)), f = check(m), b = describe(m, f).body as any;
  assert.ok(b.behaviors["B-0001"].sections.find((s: any) => s.title === "Undo").text.includes("## Not a heading"));
  assert.ok(!f.some((x) => x.rule === "operbe/section-not-allowed"));
  assert.equal(b.coverage.phone["B-0002"].note, "a | b");
  assert.ok(f.some((x) => x.rule === "operbe/declaration" && x.message.includes("when acme.nope")));
  assert.ok(f.some((x) => x.rule === "operbe/declaration" && x.message.includes("already declared")));
  const dup = f.find((x) => x.rule === "operbe/duplicate-key")!;
  assert.ok(dup && !/line \d/.test(dup.message), dup?.message);
}
// Found on fake repos: a file left mid-merge in the folder says so (it surfaced only as header-line errors).
{
  const fs = edit(files(), "operations/archive-conversation.md", (t) => t.replace("risk: changes\n", "<<<<<<< ours\nrisk: changes\n=======\nrisk: destroys\n>>>>>>> theirs\n"));
  edit(fs, "behaviors/coverage/phone.md", (t) => t + "<<<<<<< conflict 1 of 1\n");
  const f = check(read(mem(fs))).filter((x) => x.rule === "operbe/conflict");
  assert.deepEqual(f.map((x) => `${x.file}:${x.line}`), ["behaviors/coverage/phone.md:13", "operations/archive-conversation.md:8"]);
}
console.log("review: ok");
