// diff: two descriptions in, the changes between them out (formats.md, "Diff").
//
// It reads only the descriptions, never the files, so the two sides may come from anywhere: two
// commits, a release and a working copy. Every change names its record (M3). Levels say what a
// change can do to someone depending on the old side:
//   breaking  a caller or a UI built against `a` may now be wrong
//   warning   worth a look before merging
//   info      recorded, nothing more
//
// Rules for an architecture's own fields come from its declaration (`## Diff rules`); a field no
// rule covers is reported as `unclassified`, never dropped. A behavior or client action that is
// rough on either side is still being worked out, so its changes are reported at `info`, never
// as worse. Operations have no status, so this never softens an operation's change.
import type { Description } from "./describe.ts";
import type { Finding } from "./findings.ts";

export type Level = "breaking" | "warning" | "info";
export interface Change {
  kind: string;            // "<what>.<how>", e.g. operation.removed, behavior.coverage-worse
  record: string;          // the operation's or client action's name, the behavior's id; "profile" for the profile
  field?: string;          // the field, section ("section:Sentence"), UI or finding it is about
  before?: unknown;
  after?: unknown;
  level: Level;
  message: string;
}

type Obj = Record<string, any>;
const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
const show = (v: unknown) => (v === undefined ? "nothing" : Array.isArray(v) ? `[${v.join(", ")}]` : String(v));
const RISK = ["reads", "changes", "changes-rights", "destroys"];
// Coverage, best first. No row at all is worse than every value.
const COVER = ["honours", "limited", "differs", "not-here"];
const coverRank = (v: string | undefined) => (v === undefined ? COVER.length : COVER.indexOf(v) < 0 ? COVER.length : COVER.indexOf(v));

// The level of a change to one of operbe's own header fields, before -> after.
function coreLevel(what: "operation" | "behavior" | "client-action", field: string, before: any, after: any): Level {
  if (what === "operation") switch (field) {
    case "safe-to-repeat": return before === "yes" ? "breaking" : "info";          // callers may have retried it
    case "risk": return RISK.indexOf(after) > RISK.indexOf(before) ? "breaking" : "info";
    case "needs": case "taken-back-by": case "many-at-once": return "warning";
    default: return "info";
  }
  if (what === "client-action") switch (field) {
    case "class": return "breaking";                                               // a show may now send a change
    case "operations": case "available-when": case "behaviors": return "warning";
    default: return "info";
  }
  return "info";
}

export function diff(a: Description, b: Description): Change[] {
  if (a.format !== b.format) throw new TypeError(`diff: can't compare ${a.format} with ${b.format}`);
  const out: Change[] = [];
  const add = (c: Change) => out.push(c);
  const A = a.body as Obj, B = b.body as Obj;

  // Declared diff rules, newest side first: field -> change -> level.
  const rules = new Map<string, Level>();
  for (const side of [A, B]) for (const decl of Object.values<Obj>(side.architectures ?? {}))
    for (const r of decl["diff-rules"] ?? []) rules.set(`${r.field}\0${r.change}`, r.level);

  // ext.<arch>.<rest> back to the written field name.
  const extFields = (r: Obj | undefined) => {
    const m = new Map<string, unknown>();
    for (const [arch, fs] of Object.entries<Obj>(r?.ext ?? {})) for (const [k, v] of Object.entries(fs)) m.set(`${arch}.${k}`, v);
    return m;
  };

  // One kind of record, keyed by name: added, removed, and every field and section changed.
  function records(what: "operation" | "behavior" | "client-action", ra: Obj, rb: Obj) {
    for (const name of [...new Set([...Object.keys(ra), ...Object.keys(rb)])].sort()) {
      const x = ra[name], y = rb[name];
      const rough = x?.status === "rough" || y?.status === "rough";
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
        if (f === "form" && Number(y[f]) > Number(x[f])) { kind = `${what}.form-up`; l = "warning"; }       // UIs built against the old form are stale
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
  records("client-action", A["client-actions"] ?? {}, B["client-actions"] ?? {});

  // Coverage: per UI and id. Worse (a lower value, or the row gone) is a warning, unless the record is rough.
  const status = (id: string) => [B.behaviors?.[id]?.status ?? B["client-actions"]?.[id]?.status, A.behaviors?.[id]?.status ?? A["client-actions"]?.[id]?.status];
  for (const ui of [...new Set([...Object.keys(A.coverage ?? {}), ...Object.keys(B.coverage ?? {})])].sort()) {
    const ca = A.coverage?.[ui] ?? {}, cb = B.coverage?.[ui] ?? {};
    for (const id of [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort()) {
      const x = ca[id]?.value, y = cb[id]?.value;
      if (same(ca[id], cb[id])) continue;
      const worse = coverRank(y) > coverRank(x), better = coverRank(y) < coverRank(x);
      const gone = y === undefined && !B.behaviors?.[id] && !B["client-actions"]?.[id];   // the record itself left
      const rough = status(id).includes("rough");
      add({
        kind: worse ? "coverage.worse" : better ? "coverage.better" : "coverage.changed", record: id, field: ui, before: ca[id], after: cb[id],
        level: worse && !rough && !gone ? "warning" : "info",
        message: `${x ?? "no row"} -> ${y ?? "no row"}`,
      });
    }
  }

  // The profile.
  const P = A.profile ?? {}, Q = B.profile ?? {};
  for (const f of ["operbe", "architectures"]) if (!same(P[f], Q[f]))
    add({ kind: "profile.field-changed", record: "profile", field: f, before: P[f], after: Q[f], level: "info", message: `${show(P[f])} -> ${show(Q[f])}` });
  for (const ui of P.uis ?? []) if (!(Q.uis ?? []).includes(ui)) add({ kind: "profile.ui-removed", record: "profile", field: ui, level: "warning", message: `UI '${ui}' was removed` });
  for (const ui of Q.uis ?? []) if (!(P.uis ?? []).includes(ui)) add({ kind: "profile.ui-added", record: "profile", field: ui, level: "info", message: `UI '${ui}' was added` });
  // Known deviations: the list may only shrink. A deviation is matched across the two sides by its
  // key (formats.md, "Known deviations"): the backticked name it starts with, when no other line on
  // the same side starts with that name. A keyed deviation whose text changed was reworded, not
  // added: a warning, since a rewording can widen it. A line with no key is matched by its whole text.
  const deviations = (p: Obj): Map<string, string> => {
    const lines: string[] = ((p.sections ?? []).find((s: Obj) => s.title === "Known deviations")?.text ?? "")
      .split("\n").map((l: string) => l.replace(/^[-*]\s+/, "").trim()).filter(Boolean);
    const name = (l: string) => /^`[^`]+`/.exec(l)?.[0];
    const count = new Map<string, number>();
    for (const l of lines) { const n = name(l); if (n) count.set(n, (count.get(n) ?? 0) + 1); }
    return new Map(lines.map((l) => { const n = name(l); return [n && count.get(n) === 1 ? n : l, l]; }));
  };
  const da = deviations(P), db = deviations(Q);
  for (const k of [...db.keys()].sort()) {
    const d = db.get(k)!;
    if (!da.has(k)) add({ kind: "profile.deviation-added", record: "profile", field: "Known deviations", after: d, level: "breaking", message: `a known deviation was added; the list may only shrink: ${d}` });
    else if (da.get(k) !== d) add({ kind: "profile.deviation-changed", record: "profile", field: `Known deviations:${k}`, before: da.get(k), after: d, level: "warning", message: `the known deviation ${k} was reworded; check it did not widen` });
  }
  for (const k of [...da.keys()].sort()) if (!db.has(k)) add({ kind: "profile.deviation-removed", record: "profile", field: "Known deviations", before: da.get(k), level: "info", message: `a known deviation was fixed: ${da.get(k)}` });
  const decisions = (p: Obj) => (p.sections ?? []).find((s: Obj) => s.title === "Decisions")?.text;
  if (decisions(P) !== decisions(Q)) add({ kind: "profile.section-changed", record: "profile", field: "section:Decisions", before: decisions(P), after: decisions(Q), level: "info", message: "Decisions changed" });

  // Declarations themselves.
  for (const arch of [...new Set([...Object.keys(A.architectures ?? {}), ...Object.keys(B.architectures ?? {})])].sort())
    if (!same(A.architectures?.[arch], B.architectures?.[arch]))
      add({ kind: "architecture.changed", record: arch, before: A.architectures?.[arch], after: B.architectures?.[arch], level: "info", message: `the ${arch} declaration changed` });

  // Findings: an error that appears is a warning, a gap that appears is info, one that goes is info.
  // A finding is the same one when rule, file, record, field and message match; its line may move.
  const fkey = (f: Finding) => JSON.stringify([f.rule, f.file, f.record ?? "", f.field ?? "", f.message]);
  const fa = new Map(a.findings.map((f) => [fkey(f), f])), fb = new Map(b.findings.map((f) => [fkey(f), f]));
  for (const [k, f] of fb) if (!fa.has(k)) add({ kind: "finding.appeared", record: f.record ?? f.file, field: f.rule, after: f, level: f.level === "error" ? "warning" : "info", message: `${f.level} ${f.rule}: ${f.message}` });
  for (const [k, f] of fa) if (!fb.has(k)) add({ kind: "finding.resolved", record: f.record ?? f.file, field: f.rule, before: f, level: "info", message: `${f.level} ${f.rule}: ${f.message}` });
  return out;
}

// "2 breaking · 1 warning · 14 info"
export const diffSummary = (cs: Change[]): string =>
  (["breaking", "warning", "info"] as const).map((l) => `${cs.filter((c) => c.level === l).length} ${l}`).join(" · ");
