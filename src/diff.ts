// diff: two descriptions in, the changes between them out (formats.md, "Diff").
//
// It reads only the descriptions, never the files, so the two sides may come from anywhere: two
// commits, a release and a working copy. Every change names its record (M3). Levels say what a
// change can do to someone depending on the old side:
//   breaking  a caller or a front end built against `a` may now be wrong
//   warning   worth a look before merging
//   info      recorded, nothing more
//
// Every change is judged by the old side, the contract callers and front ends were built against:
// - an architecture's fields by `a`'s declared diff rules (`## Diff rules`), so a change can't
//   loosen the rule that judges it; a field no rule covers is `unclassified`, never dropped;
// - a declaration that loosens (a level lowered, a rule or required field removed, values widened)
//   is itself at least a warning, and lowering a breaking rule is breaking;
// - a behavior or action that was rough in `a` is still being worked out, so its changes
//   are info. One that was firm keeps its levels, and demoting it to rough is a warning.
// Operations have no status, so this never softens an operation's change.
// If the two bodies differ and nothing above found how, `description.changed` (warning) says so:
// the digest never changes silently.
import type { Description } from "./describe.ts";
import type { Finding } from "./findings.ts";
import { jcs } from "./jcs.ts";

export type Level = "breaking" | "warning" | "info";
export interface Change {
  kind: string;            // "<what>.<how>", e.g. operation.removed, behavior.coverage-worse
  record: string;          // the operation's or action's name, the behavior's id; "profile" for the profile
  field?: string;          // the field, section ("section:Sentence"), front end, group or finding it is about
  before?: unknown;
  after?: unknown;
  level: Level;
  message: string;
}

type Obj = Record<string, any>;
// Compared as JCS bytes, so key order (another tool, another language) never makes a change.
const same = (x: unknown, y: unknown) => jcs(x) === jcs(y);
// A value by a key from the description: own properties only, so `constructor` is just a name.
const own = (o: Obj | undefined, k: string): any => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const LEVELS: Level[] = ["info", "warning", "breaking"];
const show = (v: unknown) => (v === undefined ? "nothing" : Array.isArray(v) ? `[${v.join(", ")}]` : String(v));
const RISK = ["reads", "changes", "changes-rights", "destroys"];
// Coverage, best first. No row at all is worse than every value.
const COVER = ["honours", "limited", "differs", "not-here"];
const coverRank = (v: string | undefined) => (v === undefined ? COVER.length : COVER.indexOf(v) < 0 ? COVER.length : COVER.indexOf(v));

// The level of a change to one of operbe's own header fields, before -> after.
function coreLevel(what: "operation" | "behavior" | "action", field: string, before: any, after: any): Level {
  if (what === "operation") switch (field) {
    case "safe-to-repeat": return before === "yes" ? "breaking" : "info";          // callers may have retried it
    case "risk": {                                                                 // no risk, or one operbe doesn't know, claims nothing
      const x = RISK.indexOf(before), y = RISK.indexOf(after);
      return y < 0 ? "warning" : x < 0 ? (y === 0 ? "info" : "warning") : y > x ? "breaking" : "info";
    }
    case "needs": case "taken-back-by": case "many-at-once": return "warning";
    default: return "info";
  }
  if (what === "action") switch (field) {
    case "class": return "breaking";                                               // a show may now call a change
    case "operations": case "available-when": case "behaviors": return "warning";
    default: return "info";
  }
  if (field === "applies-to" || field === "operations") return "warning";         // a front end may no longer owe it; the outcome it describes changed
  return "info";
}

export function diff(a: Description, b: Description): Change[] {
  if (a.format !== b.format) throw new TypeError(`diff: can't compare ${a.format} with ${b.format}`);
  const out: Change[] = [];
  const add = (c: Change) => out.push(c);
  const A = a.body as Obj, B = b.body as Obj;

  // Declared diff rules, from the old side only: field \0 change -> level.
  const rulesOf = (side: Obj) => {
    const m = new Map<string, Level>();
    for (const decl of Object.values<Obj>(side.architectures ?? {})) for (const r of decl["diff-rules"] ?? []) m.set(`${r.field}\0${r.change}`, r.level);
    return m;
  };
  const rules = rulesOf(A);

  // ext.<arch>.<rest> back to the written field name.
  const extFields = (r: Obj | undefined) => {
    const m = new Map<string, unknown>();
    for (const [arch, fs] of Object.entries<Obj>(r?.ext ?? {})) for (const [k, v] of Object.entries(fs)) m.set(`${arch}.${k}`, v);
    return m;
  };

  // One kind of record, keyed by name: added, removed, and every field and section changed.
  function records(what: "operation" | "behavior" | "action", ra: Obj, rb: Obj) {
    for (const name of [...new Set([...Object.keys(ra), ...Object.keys(rb)])].sort()) {
      const x = own(ra, name), y = own(rb, name);
      const rough = x?.status === "rough";                                       // the old side: what was built against it
      const lvl = (l: Level): Level => (rough ? "info" : l);
      if (!x) { add({ kind: `${what}.added`, record: name, level: "info", message: `${what} '${name}' was added` }); continue; }
      if (!y) {
        // A rename is a removal plus an addition: names are identities across the boundary.
        const l: Level = what === "behavior" ? "warning" : "breaking";
        add({ kind: `${what}.removed`, record: name, level: lvl(l), message: `${what} '${name}' was removed${what === "behavior" ? " (retire it instead: ids are never reused)" : ""}` });
        continue;
      }
      // Core header fields.
      const core = new Set([...Object.keys(x), ...Object.keys(y)].filter((k) => !["sections", "ext", "effect"].includes(k)));
      for (const f of [...core].sort()) {
        if (same(x[f], y[f])) continue;
        if (what === "operation" && f === "class") continue;                     // reported as the effect, below
        let kind = `${what}.field-changed`, l = coreLevel(what, f, x[f], y[f]);
        if (f === "status" && y[f] === "retired") { kind = `${what}.retired`; l = what === "behavior" ? "info" : "warning"; }
        if (f === "status" && x[f] === "firm" && y[f] === "rough") { kind = `${what}.demoted`; l = "warning"; }   // front ends built it as firm
        if (f === "form" && Number(y[f]) > Number(x[f])) { kind = `${what}.form-up`; l = "warning"; }       // front ends built against the old form are stale
        add({ kind, record: name, field: f, before: x[f], after: y[f], level: lvl(l), message: `${show(x[f])} -> ${show(y[f])}` });
      }
      // M3: a class change that changes the effect, with before and after, always breaking.
      if (what === "operation" && x.class !== y.class) {
        if (x.effect !== y.effect) add({ kind: "operation.effect-changed", record: name, field: "effect", before: x.effect, after: y.effect, level: "breaking", message: `class ${show(x.class)} -> ${show(y.class)}: its effect was ${show(x.effect)} and is now ${show(y.effect)}` });
        else add({ kind: "operation.field-changed", record: name, field: "class", before: x.class, after: y.class, level: "warning", message: `${show(x.class)} -> ${show(y.class)}` });
      }
      // Sections, by title. A changed precondition is worth a look; other wording is info.
      const sec = (r: Obj) => new Map<string, string>((r.sections ?? []).map((s: Obj) => [s.title, s.text]));
      const sx = sec(x), sy = sec(y);
      for (const t of [...new Set([...sx.keys(), ...sy.keys()])].sort()) {
        if (sx.get(t) === sy.get(t)) continue;
        const l: Level = what === "operation" && t === "Holds only if" ? "warning" : "info";
        add({ kind: `${what}.section-changed`, record: name, field: `section:${t}`, before: sx.get(t), after: sy.get(t), level: lvl(l), message: `section '${t}' ${!sx.has(t) ? "was added" : !sy.has(t) ? "was removed" : "changed"}` });
      }
      // Architecture fields: ranked by the declared rules.
      const ex = extFields(x), ey = extFields(y);
      for (const f of [...new Set([...ex.keys(), ...ey.keys()])].sort()) {
        const before = ex.get(f), after = ey.get(f);
        if (same(before, after)) continue;
        const change = before === undefined ? "added" : after === undefined ? "removed" : "changed";
        const ruled = rules.get(`${f}\0${change}`);
        add({
          kind: ruled ? `${what}.field-${change}` : `${what}.field-unclassified`, record: name, field: f, before, after,
          level: lvl(ruled ?? "info"),
          message: `${change}: ${show(before)} -> ${show(after)}${ruled ? "" : " (no diff rule covers it)"}`,
        });
      }
    }
  }
  records("operation", A.operations ?? {}, B.operations ?? {});
  records("behavior", A.behaviors ?? {}, B.behaviors ?? {});
  records("action", A.actions ?? {}, B.actions ?? {});

  // Coverage: per front end and id. Worse (a lower value, or the row gone) is a warning, unless the record is rough.
  const rec = (S: Obj, id: string) => own(S.behaviors, id) ?? own(S.actions, id);
  for (const fe of [...new Set([...Object.keys(A.coverage ?? {}), ...Object.keys(B.coverage ?? {})])].sort()) {
    const ca = own(A.coverage, fe) ?? {}, cb = own(B.coverage, fe) ?? {};
    // A coverage file with no lines appearing or going: its rows (none) say nothing, so say this.
    // Found on fake repos, where an empty file fell through to description.changed.
    if ((own(A.coverage, fe) === undefined) !== (own(B.coverage, fe) === undefined) && !Object.keys(ca).length && !Object.keys(cb).length)
      add({ kind: own(A.coverage, fe) === undefined ? "coverage.file-added" : "coverage.file-removed", record: "profile", field: fe, level: "info", message: `${fe}'s coverage file, with no lines, was ${own(A.coverage, fe) === undefined ? "added" : "removed"}` });
    for (const id of [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort()) {
      const ra = own(ca, id), rb = own(cb, id), x = ra?.value, y = rb?.value;
      if (same(ra, rb)) continue;
      const worse = coverRank(y) > coverRank(x), better = coverRank(y) < coverRank(x);
      const gone = y === undefined && !rec(B, id);                                // the record itself left
      const rough = rec(A, id)?.status === "rough";
      add({
        kind: worse ? "coverage.worse" : better ? "coverage.better" : "coverage.changed", record: id, field: fe, before: ra, after: rb,
        level: worse && !rough && !gone ? "warning" : "info",
        message: `${x ?? "no row"} -> ${y ?? "no row"}`,
      });
    }
  }

  // The profile: its front ends, its groups, its known deviations, and every other field and section.
  const P = A.profile ?? {}, Q = B.profile ?? {};
  for (const f of [...new Set([...Object.keys(P), ...Object.keys(Q)])].filter((k) => !["front-ends", "groups", "sections", "ext"].includes(k)).sort())
    if (!same(own(P, f), own(Q, f))) add({ kind: "profile.field-changed", record: "profile", field: f, before: own(P, f), after: own(Q, f), level: "info", message: `${show(own(P, f))} -> ${show(own(Q, f))}` });
  const fa: string[] = P["front-ends"] ?? [], fb: string[] = Q["front-ends"] ?? [];
  for (const fe of fa) if (!fb.includes(fe)) add({ kind: "profile.front-end-removed", record: "profile", field: fe, level: "warning", message: `front end '${fe}' was removed` });
  for (const fe of fb) if (!fa.includes(fe)) add({ kind: "profile.front-end-added", record: "profile", field: fe, level: "info", message: `front end '${fe}' was added` });
  // A group's front ends are what every behavior naming it applies to: changing or removing one is a
  // warning. A new group is info: nothing could name it before (found on fake repos).
  const ga: Obj = P.groups ?? {}, gb: Obj = Q.groups ?? {};
  for (const g of [...new Set([...Object.keys(ga), ...Object.keys(gb)])].sort()) if (!same(own(ga, g), own(gb, g)))
    add({ kind: "profile.group-changed", record: "profile", field: g, before: own(ga, g), after: own(gb, g), level: own(ga, g) === undefined ? "info" : "warning", message: `group '${g}': ${show(own(ga, g))} -> ${show(own(gb, g))}` });
  const pe = extFields(P), qe = extFields(Q);
  for (const f of [...new Set([...pe.keys(), ...qe.keys()])].sort()) if (!same(pe.get(f), qe.get(f)))
    add({ kind: "profile.field-changed", record: "profile", field: f, before: pe.get(f), after: qe.get(f), level: "info", message: `${show(pe.get(f))} -> ${show(qe.get(f))}` });
  // Known deviations: the list may only shrink. A deviation is one bullet with its continuation
  // lines, matched across the two sides by its key (formats.md, "Known deviations"): the backticked
  // name it starts with, numbered when several start with the same name (`foo`, `foo` #2), or its
  // whole text when it has no name. A keyed deviation whose text changed was reworded, not added:
  // a warning, since a rewording can widen it.
  const deviations = (p: Obj): Map<string, string> => {
    const text: string = (p.sections ?? []).find((s: Obj) => s.title === "Known deviations")?.text ?? "";
    const items: string[] = [];
    for (const l of text.split("\n")) {
      if (/^[-*]\s+/.test(l)) items.push(l.replace(/^[-*]\s+/, "").trim());
      else if (l.trim()) items.length ? (items[items.length - 1] += " " + l.trim()) : items.push(l.trim());
    }
    const seen = new Map<string, number>();
    return new Map(items.map((d) => {
      const n = /^`[^`]+`/.exec(d)?.[0];
      if (!n) return [d, d];
      const k = (seen.get(n) ?? 0) + 1;
      seen.set(n, k);
      return [k > 1 ? `${n} #${k}` : n, d];
    }));
  };
  const da = deviations(P), db = deviations(Q);
  for (const k of [...db.keys()].sort()) {
    const d = db.get(k)!;
    if (!da.has(k)) add({ kind: "profile.deviation-added", record: "profile", field: "Known deviations", after: d, level: "breaking", message: `a known deviation was added; the list may only shrink: ${d}` });
    else if (da.get(k) !== d) add({ kind: "profile.deviation-changed", record: "profile", field: `Known deviations:${k}`, before: da.get(k), after: d, level: "warning", message: `the known deviation ${k} was reworded; check it did not widen` });
  }
  for (const k of [...da.keys()].sort()) if (!db.has(k)) add({ kind: "profile.deviation-removed", record: "profile", field: "Known deviations", before: da.get(k), level: "info", message: `a known deviation was fixed: ${da.get(k)}` });
  const sp = new Map<string, string>((P.sections ?? []).map((s: Obj) => [s.title, s.text])), sq = new Map<string, string>((Q.sections ?? []).map((s: Obj) => [s.title, s.text]));
  for (const t of [...new Set([...sp.keys(), ...sq.keys()])].filter((t) => t !== "Known deviations").sort()) if (sp.get(t) !== sq.get(t))
    add({ kind: "profile.section-changed", record: "profile", field: `section:${t}`, before: sp.get(t), after: sq.get(t), level: "info", message: `section '${t}' ${!sp.has(t) ? "was added" : !sq.has(t) ? "was removed" : "changed"}` });

  // Declarations themselves. Whatever changed is recorded (info); each loosening is its own change,
  // at least a warning, and breaking when the rule it lowers was breaking.
  for (const arch of [...new Set([...Object.keys(A.architectures ?? {}), ...Object.keys(B.architectures ?? {})])].sort()) {
    const x = own(A.architectures, arch), y = own(B.architectures, arch);
    if (same(x, y)) continue;
    add({ kind: "architecture.changed", record: arch, before: x, after: y, level: "info", message: `the ${arch} declaration changed` });
    const loosened = (field: string, message: string, level: Level = "warning") => add({ kind: "architecture.loosened", record: arch, field, level, message });
    const ry = new Map<string, Level>((y?.["diff-rules"] ?? []).map((r: Obj) => [`${r.field}\0${r.change}`, r.level]));
    for (const r of x?.["diff-rules"] ?? []) {
      const now: Level = ry.get(`${r.field}\0${r.change}`) ?? "info";                // a removed rule leaves the change unclassified: info
      if (LEVELS.indexOf(now) < LEVELS.indexOf(r.level))
        loosened(r.field, `the rule for ${r.field} ${r.change} went from ${r.level} to ${ry.has(`${r.field}\0${r.change}`) ? now : "no rule"}`, r.level === "breaking" ? "breaking" : "warning");
    }
    const fy = new Map<string, Obj>((y?.fields ?? []).map((f: Obj) => [`${f.field}\0${f.on}`, f]));
    for (const f of x?.fields ?? []) {
      const g = fy.get(`${f.field}\0${f.on}`);
      if (!g) { loosened(f.field, `${f.field} on ${f.on} is no longer declared`); continue; }
      if (f.required !== "no" && g.required !== "yes" && !same(f.required, g.required)) loosened(f.field, `${f.field} on ${f.on}: required ${show(typeof f.required === "object" ? `when ${f.required.when} is ${show(f.required.is)}` : f.required)} -> ${show(typeof g.required === "object" ? `when ${g.required.when} is ${show(g.required.is)}` : g.required)}`);
      if (f.values && (!g.values || g.values.some((v: string) => !f.values.includes(v)))) loosened(f.field, `${f.field} on ${f.on}: values ${show(f.values)} -> ${g.values ? show(g.values) : "any"}`);
    }
  }

  // The catch-all: the bodies differ but nothing above said how.
  if (!out.length && !same(A, B)) add({ kind: "description.changed", record: "profile", level: "warning", message: "the description changed in a way diff has no kind for; compare the two bodies" });

  // Findings: an error that appears is a warning, a gap that appears is info, one that goes is info.
  // A finding is the same one when rule, file, record, field and message match; its line may move.
  const fkey = (f: Finding) => JSON.stringify([f.rule, f.file, f.record ?? "", f.field ?? "", f.message]);
  const xa = new Map(a.findings.map((f) => [fkey(f), f])), xb = new Map(b.findings.map((f) => [fkey(f), f]));
  for (const [k, f] of xb) if (!xa.has(k)) add({ kind: "finding.appeared", record: f.record ?? f.file, field: f.rule, after: f, level: f.level === "error" ? "warning" : "info", message: `${f.level} ${f.rule}: ${f.message}` });
  for (const [k, f] of xa) if (!xb.has(k)) add({ kind: "finding.resolved", record: f.record ?? f.file, field: f.rule, before: f, level: "info", message: `${f.level} ${f.rule}: ${f.message}` });
  return out;
}

// "2 breaking · 1 warning · 14 info"
export const diffSummary = (cs: Change[]): string =>
  (["breaking", "warning", "info"] as const).map((l) => `${cs.filter((c) => c.level === l).length} ${l}`).join(" · ");
