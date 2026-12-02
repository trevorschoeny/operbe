// reconcile: the records against the names the code actually has. The host extracts the names
// (graph operation names, Swift wire names, routes, a front end's registry); operbe only compares.
//
// A record answers for code names in one of two ways:
//   - `via`: an architecture field on the record lists the code names it is (`chugg.op: room.send`);
//   - otherwise, by its own name (a route that `cell.toml` names `archive-conversation`, M2).
// Names are opaque strings, compared exactly: `*.archive` is a literal name, not a pattern.
//
//   code name no record answers for   error  operbe/reconcile-unlisted   (it crosses, unlisted)
//   name a record claims, not in code error  operbe/reconcile-absent     (the record is wrong)
//   name claimed by two records       error  operbe/reconcile-claimed-twice
//   record no code name matches       gap    operbe/reconcile-unbuilt    (listed, not built yet)
// What a host does with them (warn, refuse) is the host's business.
import type { Finding } from "./findings.ts";
import { items, str, type Model, type Rec } from "./read.ts";

export interface ReconcileQuery {
  kind: "operation" | "action";
  frontEnd?: string;      // actions: which front end's names these are (required)
  names: string[];
  via?: string;           // the field mapping a record to code names, e.g. "chugg.op"
}

export function reconcile(m: Model, q: ReconcileQuery): Finding[] {
  if (q.kind === "action" && !q.frontEnd) throw new TypeError("reconcile: an action query needs `frontEnd`");
  const out: Finding[] = [];
  const folder = (q.kind === "operation" ? m.folders.operations : m.folders.actions) ?? "actions";
  // Actions: only those this front end should have. Retired ones are no longer anyone's to build.
  // applies-to is `all`, a group, or a list of front ends and groups.
  const fes = (to: unknown): string[] => (to === "all" ? m.frontEnds : (typeof to === "string" ? [to] : Array.isArray(to) ? to : [])
    .flatMap((n: string) => (Object.hasOwn(m.groups, n) ? m.groups[n] : [n])));
  const records = q.kind === "operation" ? m.operations : m.actions.filter((a) =>
    str(a, "status") !== "retired" && fes(a.fields["applies-to"]?.value).includes(q.frontEnd!));
  const nameOf = (r: Rec) => str(r, "name") || r.stem;
  const say = (r: Rec | null, level: Finding["level"], rule: string, message: string, field?: string) => {
    const line = r && field ? r.fields[field]?.line : undefined;
    out.push({ rule, level, file: r ? r.file : folder, ...(line ? { line } : {}), ...(r ? { record: nameOf(r) } : {}), ...(field ? { field } : {}), message });
  };

  const code = new Set(q.names), owner = new Map<string, Rec>(), matched = new Set<Rec>(), claimedAny = new Set<Rec>();
  if (q.via) for (const r of records) {
    for (const c of items(r.fields[q.via]?.value)) {
      claimedAny.add(r);
      if (owner.has(c) && owner.get(c) !== r) { say(r, "error", "operbe/reconcile-claimed-twice", `${q.via} '${c}' is also claimed by ${nameOf(owner.get(c)!)}`, q.via); continue; }
      owner.set(c, r);
      if (!code.has(c)) say(r, "error", "operbe/reconcile-absent", `${q.via} '${c}' is not a name the code defines`, q.via);
    }
  }
  const byName = new Map(records.map((r) => [nameOf(r), r]));
  for (const n of [...code].sort()) {
    // A record that lists its names in --via answers for those only, never for its own name too.
    const r = owner.get(n) ?? (byName.get(n) && !claimedAny.has(byName.get(n)!) ? byName.get(n) : undefined);
    if (r) matched.add(r);
    else say(null, "error", "operbe/reconcile-unlisted", `'${n}' is in the code${q.frontEnd ? ` (${q.frontEnd})` : ""}, but no ${q.kind} record ${q.via ? `names it in ${q.via} or ` : ""}has that name`);
  }
  // A record whose claims are all absent already has an error for each; don't add a gap on top.
  for (const r of records) if (!matched.has(r) && !claimedAny.has(r))
    say(r, "gap", "operbe/reconcile-unbuilt", `no name in the code${q.frontEnd ? ` (${q.frontEnd})` : ""} matches this ${q.kind}${q.via ? ` (by name; it has no ${q.via})` : ""}`);
  return out;
}
