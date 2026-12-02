// describe: the model in, the description out (formats.md, "The description"). Other languages
// read this JSON and never parse the markdown.
//
//   { format, body, digest, derived, findings }
//
// `body` is what the files say, normalized, and nothing else. Its bytes are RFC 8785 JSON (JCS)
// and `digest` is the SHA-256 of them, so the same files give the same digest on any machine and
// with any build that writes this format. Every rule below that shapes the body is part of the
// format: changing one, even adding an optional field, means a new `format`.
//
// `derived` (tallies, rollups, the tool's version) and `findings` sit outside the hash: they may
// change with the tool.
import { createHash } from "node:crypto";
import { KNOWN, whole } from "./check.ts";
import { sortFindings, type Finding } from "./findings.ts";
import { jcs } from "./jcs.ts";
import { dict, str, type Model, type Rec } from "./read.ts";
import { VERSION } from "./version.ts";

export const FORMAT = "operbe.description/1";

type Json = string | number | boolean | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
export interface Description { format: string; body: Obj; digest: string; derived: Obj; findings: Finding[] }

// A query reads, a change changes, a signal passes: pinned by format/1.
const EFFECT: Record<string, string> = { query: "reads", change: "changes", signal: "passes" };
// Risk from lowest to highest, for an action's rollup.
const RISK_ORDER = ["reads", "changes", "changes-rights", "destroys"];

// One record's header and sections, normalized:
// - operbe's own fields as written; `form` as an integer when it is one;
// - an empty value is the same as no field, so it is left out;
// - unknown unprefixed fields are left out (check reports them);
// - `arch.field` goes to ext.arch.field, as written;
// - sections in written order, each { title, text } (text LF-normalized and trimmed by read).
function record(r: Rec): Obj {
  // Every map keyed by something a file says has no prototype (dict): see read.ts.
  const out = dict<Json>(), ext = dict<Obj>();
  for (const [k, { value }] of Object.entries(r.fields)) {
    if (value === "") continue;
    const dot = k.indexOf(".");
    if (dot >= 0) (ext[k.slice(0, dot)] ??= dict())[k.slice(dot + 1)] = value;
    else if (KNOWN[r.kind].includes(k)) out[k] = k === "form" && whole(value as string) ? Number(value) : value;
  }
  out.sections = r.sections.map((s) => ({ title: s.title, text: s.text }));
  if (Object.keys(ext).length) out.ext = ext;
  return out;
}

// Records keyed by name (id for behaviors). If two files give the same key, the first (by path) is kept.
function keyed(rs: Rec[], key: string, extra: (r: Rec, o: Obj) => void = () => {}): Obj {
  const out = dict<Json>();
  for (const r of rs) {
    if (!r.readable) continue;
    const k = str(r, key) || r.stem;
    if (Object.hasOwn(out, k)) continue;
    const o = record(r);
    delete o[key];                                               // the key is the record's name already
    extra(r, o);
    out[k] = o;
  }
  return out;
}

export function body(m: Model): Obj {
  if (!m.profile) return {};
  const profile = record(m.profile);
  for (const k of ["operations", "behaviors", "actions"]) delete profile[k];   // folders: where, not what
  const behaviorIds = new Set(m.behaviors.map((b) => str(b, "id")));
  const actionNames = new Set(m.actions.map((a) => str(a, "name")));

  // Coverage: per front end with a file, per row that names a behavior or action. First row wins.
  const coverage = dict<Json>();
  for (const fe of m.frontEnds) {
    const lines = m.coverage[fe]?.lines;
    if (!lines) continue;
    const rows = dict<Json>();
    for (const { cells: [id, value, form, note] } of lines) {
      if (note === undefined || Object.hasOwn(rows, id) || !(behaviorIds.has(id) || actionNames.has(id))) continue;
      rows[id] = { value, ...(form ? { form: whole(form) ? Number(form) : form } : {}), ...(note ? { note } : {}) };
    }
    coverage[fe] = rows;
  }

  // Declarations: fields sorted by (field, on), diff rules by (field, change); their order means nothing.
  const architectures = dict<Json>();
  for (const a of m.architectures) architectures[a.name] = {
    fields: [...a.fields].sort((x, y) => cmp(x.field, y.field) || cmp(x.on, y.on))
      .map((f) => ({ field: f.field, on: f.on, required: f.required, ...(f.values ? { values: f.values } : {}) })),
    "diff-rules": [...a.diffRules].sort((x, y) => cmp(x.field, y.field) || cmp(x.change, y.change))
      .map((r) => ({ field: r.field, change: r.change, level: r.level })),
  };

  return {
    profile,
    operations: keyed(m.operations, "name", (_r, o) => { const e = EFFECT[o.class as string]; if (e) o.effect = e; }),
    behaviors: keyed(m.behaviors, "id"),
    ...(m.folders.actions !== null ? { actions: keyed(m.actions, "name") } : {}),
    coverage,
    architectures,
  };
}
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// What follows from the body, for readers who'd otherwise compute it themselves. Not hashed.
function derived(b: Obj): Obj {
  const ops = (b.operations ?? {}) as { [k: string]: Obj };
  const behs = (b.behaviors ?? {}) as { [k: string]: Obj };
  const acts = (b.actions ?? {}) as { [k: string]: Obj };
  const fes = ((b.profile as Obj)?.["front-ends"] ?? []) as string[];
  const groups = ((b.profile as Obj)?.groups ?? {}) as { [k: string]: Json };
  const names = (v: Json | undefined) => (Array.isArray(v) ? (v as string[]) : []);
  // applies-to as front ends: `all`, a group, or a list of front ends and groups.
  const appliesTo = (a: Json | undefined): string[] =>
    a === "all" ? fes : (typeof a === "string" ? [a] : names(a)).flatMap((n) => (Object.hasOwn(groups, n) ? names(groups[n]) : [n]));
  const sorted = (xs: string[]) => [...xs].sort(cmp);

  // used-by: which behaviors describe each operation's outcome, and which actions call it.
  const usedBy = dict<Json>();
  for (const op of Object.keys(ops)) usedBy[op] = {
    behaviors: sorted(Object.keys(behs).filter((id) => names(behs[id].operations).includes(op))),
    actions: sorted(Object.keys(acts).filter((n) => names(acts[n].operations).includes(op))),
  };
  // Status counts per kind.
  const statuses = (rs: { [k: string]: Obj }) => {
    const t: Obj = { firm: 0, rough: 0, retired: 0 };
    for (const r of Object.values(rs)) if (Object.hasOwn(t, r.status as string)) (t[r.status as string] as number)++;
    return t;
  };
  // Coverage tallies per front end: each value, and `unbuilt` for applying behaviors with no row.
  const tallies = dict<Json>();
  for (const fe of fes) {
    const rows = ((b.coverage as Obj)[fe] ?? {}) as { [k: string]: Obj };
    const t: Obj = { honours: 0, differs: 0, limited: 0, "not-here": 0, unbuilt: 0 };
    for (const [id, r] of Object.entries(behs)) {
      const applies = appliesTo(r["applies-to"]).includes(fe);
      if (!applies || r.status === "retired") continue;
      const v = rows[id]?.value as string | undefined;
      if (v && Object.hasOwn(t, v)) (t[v] as number)++; else if (!v) (t.unbuilt as number)++;
    }
    tallies[fe] = t;
  }
  // Per action: its class, the highest risk among the operations it calls, and whether any of them
  // can't be taken back (a change or signal with taken-back-by: nothing).
  const rollup = dict<Json>();
  for (const [n, a] of Object.entries(acts)) {
    const its = names(a.operations).map((o) => ops[o]).filter(Boolean);
    const risk = its.map((o) => RISK_ORDER.indexOf(o.risk as string)).reduce((x, y) => Math.max(x, y), -1);
    rollup[n] = {
      class: a.class ?? "",
      ...(risk >= 0 ? { risk: RISK_ORDER[risk] } : {}),
      irreversible: its.some((o) => o.effect !== "reads" && o["taken-back-by"] === "nothing"),
    };
  }
  return {
    tool: `operbe ${VERSION}`,
    "used-by": usedBy,
    statuses: { behaviors: statuses(behs), ...(b.actions ? { actions: statuses(acts) } : {}) },
    coverage: tallies,
    actions: rollup,
  };
}

// The exact bytes the digest is taken over.
export const bodyBytes = (b: Obj): string => jcs(b);
export const digestOf = (b: Obj): string => `sha256:${createHash("sha256").update(bodyBytes(b), "utf8").digest("hex")}`;

export function describe(m: Model, findings: Finding[]): Description {
  const b = body(m);
  return { format: FORMAT, body: b, digest: digestOf(b), derived: derived(b), findings: sortFindings(findings) };
}

// A description read back from text (a file, another tool's output). It is trusted only as far as
// it checks out: this format, a body whose digest is recomputed here and matches, and a findings
// list. Anything else throws a TypeError saying what is wrong.
export function parseDescription(text: string): Description {
  let d: any;
  try { d = JSON.parse(text); } catch { throw new TypeError("not JSON"); }
  if (typeof d?.format !== "string") throw new TypeError("no format; not a description");
  if (d.format !== FORMAT) throw new TypeError(`format ${d.format}; this build reads ${FORMAT}`);
  if (!d.body || typeof d.body !== "object" || Array.isArray(d.body)) throw new TypeError("no body");
  if (!Array.isArray(d.findings)) throw new TypeError("no findings list");
  let digest: string;
  try { digest = digestOf(d.body); } catch (e) { throw new TypeError(`its body can't be hashed: ${(e as Error).message}`); }
  if (d.digest !== digest) throw new TypeError(`its digest is ${d.digest}, but its body hashes to ${digest}: the body was changed after it was described`);
  return d as Description;
}
