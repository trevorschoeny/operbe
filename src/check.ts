// check: the model in, findings out. operbe's own rules, one by one, as formats.md states them.
// Messages match operbe 0.2's check.py word for word where the rule is the same, so the two can be
// compared on the same projects (test/parity.ts).
//
// A host adds its own rules by concatenating: `[...check(m), ...myRules(m)]`. Nothing here loads code.
import type { Finding } from "./findings.ts";
import { list, section, str, type DeclaredField, type Model, type Rec } from "./read.ts";

const CLASSES = ["query", "change", "signal"];
const REASONS = ["side-effect", "different-right", "together", "restricted-state", "intent"];
const RISKS = ["reads", "changes", "destroys", "changes-rights"];
const BATCH = ["none", "all-or-nothing", "per-item"];
const STATUSES = ["rough", "firm", "retired"];
const COVER = ["honours", "differs", "limited", "not-here"];
const B_REQUIRED = ["Statement", "Examples", "Changes"];
const B_OPTIONAL = ["Flow", "Appears when", "Usable when", "Undo", "Differs on"];
const A_CLASSES = ["show", "prepare", "do"];
const A_ORDER = ["Sentence", "Inputs", "Unavailable", "Result"];
const A_RESULTS = ["done", "refused", "waiting", "started", "unknown"];
const NAME = /^[a-z0-9]+(-[a-z0-9]+)+$/;
const B_ID = /^B-\p{Nd}+$/u;

// The unprefixed fields each kind may carry. Unprefixed names are operbe's namespace, so any other
// is a typo (`aprove:`) or a field that belongs under an architecture's prefix.
export const KNOWN: Record<Rec["kind"], string[]> = {
  "profile": ["operbe", "operations", "behaviors", "client-actions", "uis", "architectures"],
  "operation": ["name", "class", "named-because", "needs", "safe-to-repeat", "taken-back-by", "risk", "many-at-once"],
  "behavior": ["id", "name", "status", "form", "applies-to", "operations", "replaced-by", "client-actions"],
  "client-action": ["name", "class", "status", "form", "behaviors", "operations", "show-because", "local", "available-when", "applies-to", "replaced-by"],
  "architecture": ["architecture", "format"],
};
const VERSION = "1";                                             // the profile's `operbe:` this build reads

// Lists the way check.py printed them (Python's list form), so messages match.
const py = (xs: string[]) => `[${xs.map((x) => `'${x}'`).join(", ")}]`;
const sorted = (xs: string[]) => [...xs].sort();
// A form is a whole number a description can hold: digits, and no bigger than a safe integer.
export const whole = (v: string) => /^[0-9]+$/.test(v) && Number.isSafeInteger(Number(v));
const items = (text: string) => [...text.matchAll(/^- ([^:\n]+):/gm)].map((m) => m[1].trim());   // "- name: ..." list items
const sends = (cls: string | undefined) => cls === "change" || cls === "signal";

export function check(m: Model): Finding[] {
  const out: Finding[] = [...m.findings];
  if (!m.profile) return out;
  const p = m.profile;

  // Findings about a record. With a field, the finding points at that field's line.
  const at = (level: Finding["level"]) => (r: Rec, rule: string, message: string, field?: string) => {
    const line = field ? r.fields[field]?.line : undefined;
    const record = r.kind === "profile" ? undefined : r.kind === "behavior" ? str(r, "id") || r.stem : str(r, "name") || r.stem;
    out.push({ rule, level, file: r.file, ...(line ? { line } : {}), ...(record ? { record } : {}), ...(field ? { field } : {}), message });
  };
  const err = at("error"), gap = at("gap");
  const need = (r: Rec, keys: string[]) => { for (const k of keys) if (!(k in r.fields)) err(r, "operbe/field-missing", `missing header field '${k}'`, k); };
  const asList = (r: Rec, key: string) => {
    if (key in r.fields && !Array.isArray(r.fields[key].value)) err(r, "operbe/not-a-list", `${key} must be a list: [a, b]`, key);
    return list(r, key);
  };
  const has = (r: Rec, title: string) => !!section(r, title);
  const needSections = (r: Rec, titles: string[]) => { for (const t of titles) if (!has(r, t)) err(r, "operbe/section-missing", `missing or empty section '${t}'`); };
  const appliesTo = (r: Rec) => { const a = r.fields["applies-to"]?.value; return a === "all" ? m.uis : Array.isArray(a) ? a : []; };
  const appliesOk = (r: Rec) => {
    const a = r.fields["applies-to"]?.value;
    if (a === "all") return;
    if (!Array.isArray(a) || !a.length) return err(r, "operbe/applies-to", "applies-to must be 'all' or a list of UIs", "applies-to");
    for (const u of a) if (!m.uis.includes(u)) err(r, "operbe/applies-to", `applies-to names '${u}', which is not a UI in operbe.md`, "applies-to");
  };
  const formOf = (r: Rec) => (whole(str(r, "form")) ? Number(str(r, "form")) : 0);
  const formOk = (r: Rec) => { if (formOf(r) < 1) err(r, "operbe/form", "form must be a whole number, 1 or more", "form"); };
  const replacedOk = (r: Rec, what: string) => {
    const retired = str(r, "status") === "retired", by = r.fields["replaced-by"]?.value;
    if (retired && !by) err(r, "operbe/replaced-by", `a retired ${what} must say what replaced it`, "replaced-by");
    if (!retired && by) err(r, "operbe/replaced-by", `replaced-by is only for a retired ${what}`, "replaced-by");
  };
  const orderOk = (r: Rec, order: string[]) => {
    const rank = (t: string) => (order.includes(t) ? order.indexOf(t) : 99);
    const titles = r.sections.map((s) => s.title);
    if (titles.join("\0") !== [...titles].sort((a, b) => rank(a) - rank(b)).join("\0")) err(r, "operbe/section-order", "sections are out of order");
  };
  const readable = (r: Rec) => { if (!r.readable) err(r, "operbe/no-header", "no header between --- lines"); return r.readable; };

  // Fields: unknown unprefixed ones are errors; a prefixed one needs its architecture declared.
  const archs = list(p, "architectures");
  const fieldsOk = (r: Rec) => {
    for (const k of Object.keys(r.fields)) {
      const dot = k.indexOf(".");
      if (dot < 0) { if (!KNOWN[r.kind].includes(k)) err(r, "operbe/unknown-field", `'${k}' is not an operbe field; an architecture's field takes its prefix ('${archs[0] ?? "<architecture>"}.${k}')`, k); }
      else if (!archs.includes(k.slice(0, dot))) err(r, "operbe/undeclared-architecture", `'${k}' belongs to an architecture '${k.slice(0, dot)}' that operbe.md doesn't declare under 'architectures'`, k);
      else {
        const decl = m.architectures.find((a) => a.name === k.slice(0, dot));
        if (decl && !decl.fields.some((f) => f.field === k && f.on === r.kind)) err(r, "operbe/undeclared-field", `'${k}' isn't declared for a ${r.kind} in ${decl.file}`, k);
      }
    }
    declaredOk(r);
  };
  // What an architecture's declaration asks of each record: its required fields, and their values.
  // Findings carry the architecture's own rule ids (`chugg/field-missing`). A rough record that
  // lacks a required field gets a gap, not an error: it is still being worked out.
  const applies = (d: DeclaredField, r: Rec) => {
    if (d.required === "yes" || d.required === "no") return d.required === "yes";
    const v = r.fields[d.required.when]?.value ?? "";
    return (Array.isArray(v) ? v : [v]).some((x) => (d.required as { is: string[] }).is.includes(x));
  };
  const declaredOk = (r: Rec) => {
    for (const a of m.architectures) for (const d of a.fields) {
      if (d.on !== r.kind) continue;
      const v = r.fields[d.field]?.value;
      if (v === undefined || v === "") {
        if (!applies(d, r)) continue;
        const why = typeof d.required === "object" ? ` when ${d.required.when} is ${d.required.is.length > 1 ? `[${d.required.is.join(", ")}]` : d.required.is[0]}` : "";
        (str(r, "status") === "rough" ? gap : err)(r, `${a.name}/field-missing`, `missing '${d.field}', which ${a.file} requires${why}`, d.field);
      } else if (d.values) for (const x of Array.isArray(v) ? v : [v]) if (!d.values.includes(x))
        err(r, `${a.name}/field-value`, `${d.field} '${x}' must be one of [${d.values.join(", ")}]`, d.field);
    }
  };

  // 0. The profile.
  if (readable(p)) {
    need(p, ["operbe", "operations", "behaviors", "uis"]);
    if ("operbe" in p.fields && str(p, "operbe") !== VERSION) err(p, "operbe/version", `this build of operbe reads 'operbe: ${VERSION}'; this project says '${str(p, "operbe")}'`, "operbe");
    for (const t of ["Decisions", "Known deviations"]) if (!p.sections.some((s) => s.title === t)) err(p, "operbe/section-missing", `missing section '${t}'`);
    fieldsOk(p);
  }
  const { operations: opsDir, behaviors: behDir, clientActions: actDir } = m.folders;
  for (const d of [opsDir, behDir]) if (m.absent.includes(d)) err(p, "operbe/folder-missing", `the folder '${d.split("/").pop()}' it names does not exist`, d === opsDir ? "operations" : "behaviors");
  let actions = actDir !== null;
  if (actDir === "") { if (!m.findings.some((f) => f.rule === "operbe/path" && f.field === "client-actions")) err(p, "operbe/client-actions-folder", "client-actions is empty; name the folder, or remove the line", "client-actions"); actions = false; }
  else if (actDir !== null && (actDir === opsDir || actDir === behDir)) { err(p, "operbe/client-actions-folder", "client-actions must be a folder of its own", "client-actions"); actions = false; }
  else if (actDir !== null && m.absent.includes(actDir)) { err(p, "operbe/folder-missing", `the folder '${actDir.split("/").pop()}' it names does not exist`, "client-actions"); actions = false; }

  // The declarations themselves: a `when <field>` names a field the record kind can carry.
  for (const a of m.architectures) for (const d of a.fields) {
    if (typeof d.required !== "object") continue;
    const w = d.required.when;
    if (!KNOWN[d.on].includes(w) && !m.architectures.some((x) => x.fields.some((f) => f.field === w && f.on === d.on)))
      out.push({ rule: "operbe/declaration", level: "error", file: a.file, line: d.line, message: `'when ${w}' names a field a ${d.on} doesn't have` });
  }

  // 1. Operations.
  const ops = new Map<string, string>();                         // name -> class
  for (const o of m.operations) {
    if (!readable(o)) continue;
    const name = str(o, "name"), cls = str(o, "class");
    need(o, ["name", "class"]);
    fieldsOk(o);
    if (name !== o.stem) err(o, "operbe/name-mismatch", `name '${name}' doesn't match the file name`, "name");
    if (!NAME.test(name)) err(o, "operbe/name-form", "name must be lowercase words joined by hyphens: a verb, then the thing", "name");
    ops.set(name, cls);
    if (!CLASSES.includes(cls)) err(o, "operbe/class", `class must be one of ${py(sorted(CLASSES))}`, "class");
    // A stub (name and class, no sections) says its facts live in the project's interface language.
    // Architecture fields don't count: a stub with `chugg.op` is still a stub.
    const stub = Object.keys(o.fields).filter((k) => !k.includes(".")).length <= 2 && !o.sections.length;
    if (stub) continue;
    need(o, ["needs", "safe-to-repeat", "taken-back-by", "risk", "many-at-once"]);
    const because = str(o, "named-because");
    if (because && !REASONS.includes(because)) err(o, "operbe/named-because", `named-because must be empty or one of ${py(sorted(REASONS))}`, "named-because");
    if (because && cls !== "change") err(o, "operbe/named-because", "only a change can be named-because", "named-because");
    if (!["yes", "no"].includes(str(o, "safe-to-repeat"))) err(o, "operbe/safe-to-repeat", "safe-to-repeat must be yes or no", "safe-to-repeat");
    if (!RISKS.includes(str(o, "risk"))) err(o, "operbe/risk", `risk must be one of ${py(sorted(RISKS))}`, "risk");
    if (cls === "query" && str(o, "safe-to-repeat") === "no") err(o, "operbe/query-repeat", "a query is always safe to repeat", "safe-to-repeat");
    if (cls === "query" && str(o, "risk") !== "reads") err(o, "operbe/risk", "a query's risk is always 'reads'", "risk");
    if (!BATCH.includes(str(o, "many-at-once"))) err(o, "operbe/many-at-once", `many-at-once must be one of ${py(sorted(BATCH))}`, "many-at-once");
    needSections(o, ["Sentence", "Holds only if"]);
  }
  for (const o of m.operations) {
    const t = str(o, "taken-back-by");
    if (t && t !== "nothing" && t !== "itself" && !ops.has(t)) err(o, "operbe/unknown-reference", `taken-back-by '${t}' is not an operation`, "taken-back-by");
  }

  // 2. Behaviors.
  interface B { rec: Rec; name: string; status: string; form: number; uis: string[]; callable: boolean; sends: boolean }
  const behaviors = new Map<string, B>(), names = new Map<string, string>();
  for (const b of m.behaviors) {
    if (!readable(b)) continue;
    const id = str(b, "id"), name = str(b, "name"), status = str(b, "status");
    need(b, ["id", "name", "status", "form", "applies-to", "operations"]);
    fieldsOk(b);
    if (id !== b.stem) err(b, "operbe/name-mismatch", `id '${id}' doesn't match the file name`, "id");
    if (!B_ID.test(id)) err(b, "operbe/id-form", "id must be B- and a number", "id");
    if (!name) err(b, "operbe/name-empty", "name is empty", "name");
    if (names.has(name)) err(b, "operbe/name-duplicate", `name '${name}' is already used by ${names.get(name)}`, "name");
    names.set(name, id);
    if (!STATUSES.includes(status)) err(b, "operbe/status", `status must be one of ${py(sorted(STATUSES))}`, "status");
    formOk(b);
    appliesOk(b);
    const bOps = asList(b, "operations");
    for (const o of bOps) if (!ops.has(o)) err(b, "operbe/unknown-reference", `operation '${o}' is not in the operation list`, "operations");
    replacedOk(b, "behavior");
    needSections(b, B_REQUIRED);
    for (const s of b.sections) if (![...B_REQUIRED, ...B_OPTIONAL].includes(s.title)) err(b, "operbe/section-not-allowed", `section '${s.title}' is not allowed`);
    orderOk(b, ["Statement", ...B_OPTIONAL, "Examples", "Changes"]);
    const examples = section(b, "Examples").match(/^- /gm)?.length ?? 0;
    if (status === "firm" && examples < 2) err(b, "operbe/examples", "a firm behavior needs at least two examples");
    behaviors.set(id, { rec: b, name, status, form: formOf(b), uis: appliesTo(b), callable: str(b, "client-actions") !== "none", sends: bOps.some((o) => sends(ops.get(o))) });
  }
  for (const b of m.behaviors) { const r = str(b, "replaced-by"); if (r && !behaviors.has(r)) err(b, "operbe/unknown-reference", `replaced-by '${r}' is not a behavior`, "replaced-by"); }

  // 3. Client actions, if the project keeps them.
  interface A { status: string; behaviors: string[]; form: number; uis: string[] }
  const acts = new Map<string, A>();
  if (actions) {
    for (const a of m.clientActions) {
      if (!readable(a)) continue;
      const name = str(a, "name"), cls = str(a, "class"), status = str(a, "status");
      need(a, ["name", "class", "status", "form", "behaviors", "operations", "available-when", "applies-to"]);
      fieldsOk(a);
      if (name !== a.stem) err(a, "operbe/name-mismatch", `name '${name}' doesn't match the file name`, "name");
      if (!NAME.test(name)) err(a, "operbe/name-form", "name must be lowercase words joined by hyphens: a verb, then the thing", "name");
      if (!A_CLASSES.includes(cls)) err(a, "operbe/class", `class must be one of ${py(sorted(A_CLASSES))}`, "class");
      if (!STATUSES.includes(status)) err(a, "operbe/status", `status must be one of ${py(sorted(STATUSES))}`, "status");
      const behs = asList(a, "behaviors");
      if (!behs.length) err(a, "operbe/behaviors-empty", "a client action must name at least one behavior it carries out", "behaviors");
      for (const id of behs) {
        const known = behaviors.get(id);
        if (!known) err(a, "operbe/unknown-reference", `behavior '${id}' is not in the behavior list`, "behaviors");
        else if (known.status === "retired" && status !== "retired") err(a, "operbe/behavior-retired", `behavior '${id}' is retired`, "behaviors");
        else if (!known.callable) err(a, "operbe/behavior-not-callable", `behavior '${id}' says 'client-actions: none', but this action carries it out`, "behaviors");
      }
      const used = asList(a, "operations");
      for (const o of used) if (!ops.has(o)) err(a, "operbe/unknown-reference", `operation '${o}' is not in the operation list`, "operations");
      const sent = used.filter((o) => sends(ops.get(o)));
      const local = str(a, "local") === "yes", because = str(a, "show-because").trim();
      // The class must not lie: a show sends only queries, unless the project decided the change is
      // a consequence the person already agreed to, and says so in show-because.
      if (cls === "show" && sent.length && !because) err(a, "operbe/show-sends", `a show may send only queries, but lists ${py(sent)}; if the project decided this change is already agreed to, say why in 'show-because'`, "operations");
      if (a.fields["show-because"]?.value && !(cls === "show" && sent.length)) err(a, "operbe/show-because", "'show-because' is only for a show that lists a change", "show-because");
      if (cls === "do" && !sent.length && !local) err(a, "operbe/do-sends", "a do must list at least one operation that is a change or a signal, or say 'local: yes'", "operations");
      if (local && cls !== "do") err(a, "operbe/local", "'local: yes' is only for a do", "local");
      if (cls === "prepare" && sent.length) gap(a, "operbe/prepare-sends", `a prepare that lists ${py(sent)}; make sure nobody else can see or is bound by what it sends`, "operations");
      if (!a.fields["available-when"]?.value) err(a, "operbe/available-when", "available-when is empty; write 'always' if there is no condition", "available-when");
      formOk(a);
      appliesOk(a);
      replacedOk(a, "client action");
      needSections(a, ["Sentence", "Result"]);
      for (const s of a.sections) if (!A_ORDER.includes(s.title)) err(a, "operbe/section-not-allowed", `section '${s.title}' is not allowed`);
      orderOk(a, A_ORDER);
      // Every input in the sentence is stated under Inputs, and nothing else is.
      const braces = new Set([...section(a, "Sentence").matchAll(/\{([^{}]+)\}/g)].map((x) => x[1]));
      const stated = new Set(items(section(a, "Inputs")));
      for (const x of sorted([...braces].filter((x) => !stated.has(x)))) err(a, "operbe/inputs", `input '{${x}}' in the sentence has no line under Inputs`);
      for (const x of sorted([...stated].filter((x) => !braces.has(x)))) err(a, "operbe/inputs", `Inputs lists '${x}', which is not in the sentence`);
      const kinds = items(section(a, "Result"));
      for (const k of kinds) if (!A_RESULTS.includes(k)) err(a, "operbe/result", `result '${k}' must be one of ${py(sorted(A_RESULTS))}`);
      if (section(a, "Result") && !kinds.includes("done")) err(a, "operbe/result", "Result must say what 'done' reports");
      acts.set(name, { status, behaviors: behs, form: formOf(a), uis: appliesTo(a) });
    }
    for (const a of m.clientActions) { const r = str(a, "replaced-by"); if (r && !acts.has(r)) err(a, "operbe/unknown-reference", `replaced-by '${r}' is not a client action`, "replaced-by"); }
    // A firm behavior that sends something should be callable, or say why not.
    const carried = new Set([...acts.values()].filter((a) => a.status !== "retired").flatMap((a) => a.behaviors));
    for (const [id, b] of behaviors)
      if (b.status === "firm" && b.sends && b.callable && !carried.has(id))
        gap(b.rec, "operbe/not-carried", `${id} '${b.name}' is firm, sends a change or a signal, and no client action carries it out (or mark it 'client-actions: none')`);
  }

  // 4. Coverage. A coverage finding is about a file, not a record header, so it is built by hand.
  const table = new Map<string, string>();                       // "id\0ui" -> value
  const key = (id: string, ui: string) => `${id}\0${ui}`;
  for (const ui of m.uis) {
    const { file, lines } = m.coverage[ui];
    const cov = (level: Finding["level"], rule: string, message: string, line?: number, record?: string) =>
      out.push({ rule, level, file, ...(line ? { line } : {}), ...(record ? { record } : {}), message });
    if (!lines) { cov("gap", "operbe/coverage-missing", "no coverage file for this UI yet"); continue; }
    for (const { line, cells } of lines) {
      const first = cells[0], known = behaviors.has(first) || acts.has(first);
      if (!known && !B_ID.test(first) && !(acts.size && NAME.test(first))) continue;   // headings, totals, notes
      if (cells.length < 4) { cov("error", "operbe/coverage-row", `${first}: a coverage line has four cells: id, value, form, note`, line, first); continue; }
      const [id, value, form, note] = cells;
      if (!known) { cov("error", "operbe/unknown-reference", `${id} is not a behavior` + (acts.size ? " or a client action" : ""), line, id); continue; }
      const b = behaviors.get(id) ?? acts.get(id)!;
      if (table.has(key(id, ui))) cov("error", "operbe/coverage-duplicate", `${id} has more than one line`, line, id);
      if (!b.uis.includes(ui)) cov("error", "operbe/coverage-ui", `${id} doesn't apply to ${ui}`, line, id);
      if (!COVER.includes(value)) cov("error", "operbe/coverage-value", `${id}: value must be one of ${py(sorted(COVER))}`, line, id);
      if (["differs", "limited", "not-here"].includes(value) && !note) cov("error", "operbe/coverage-note", `${id}: '${value}' needs a note`, line, id);
      if (value !== "not-here") {
        if (!whole(form)) cov("error", "operbe/coverage-form", `${id}: '${value}' needs the form it was built against`, line, id);
        else if (Number(form) > b.form) cov("error", "operbe/coverage-form", `${id}: form ${form} is newer than the record (form ${b.form})`, line, id);
        else if (Number(form) < b.form) cov("gap", "operbe/coverage-stale", `${id} was built against form ${form}; the record is now form ${b.form}`, line, id);
      }
      if (value === "differs") cov("gap", "operbe/coverage-differs", `${id} differs (${note})`, line, id);
      table.set(key(id, ui), value);
    }
  }
  // Only UIs the profile lists: one that it doesn't is already an applies-to error.
  const missing = (ui: string, id: string, message: string) => out.push({ rule: "operbe/not-built", level: "gap", file: m.coverage[ui].file, record: id, message });
  for (const [id, b] of behaviors)                               // the forward check: firm means every UI builds it
    if (b.status === "firm") for (const ui of b.uis) if (m.uis.includes(ui) && !table.has(key(id, ui))) missing(ui, id, `${id} '${b.name}' is firm and not yet built`);
  for (const [name, a] of acts)                                  // every UI offers each firm client action, or says why not
    for (const ui of a.uis) {
      if (!m.coverage[ui]?.lines) continue;
      if (!table.has(key(name, ui))) { if (a.status === "firm") missing(ui, name, `client action '${name}' is firm and not yet built`); }
      else if (table.get(key(name, ui)) !== "not-here")
        for (const id of a.behaviors)                            // an action built ahead of the behavior it carries out
          if (behaviors.get(id)?.uis.includes(ui) && !table.has(key(id, ui))) missing(ui, name, `client action '${name}' is built, but ${id} which it carries out has no coverage line`);
    }
  return out;
}

// The status counts behind the summary line: how far each kind of record has firmed up.
// Retired records don't count: `firm` out of everything still wanted.
export interface Counts {
  errors: number; gaps: number;
  behaviors: { firm: number; rough: number; retired: number } | null;     // null: not counted (reconcile)
  clientActions: { firm: number; rough: number; retired: number } | null;   // null: the project keeps none
}
export function counts(m: Model, findings: Finding[]): Counts {
  const tally = (rs: Rec[]) => {
    const t = { firm: 0, rough: 0, retired: 0 };
    for (const r of rs) { const s = str(r, "status"); if (Object.hasOwn(t, s)) t[s as keyof typeof t]++; }
    return t;
  };
  return {
    errors: findings.filter((f) => f.level === "error").length,
    gaps: findings.filter((f) => f.level === "gap").length,
    behaviors: tally(m.behaviors),
    clientActions: m.folders.clientActions ? tally(m.clientActions) : null,
  };
}
// "0 errors · 18 gaps · behaviors 0/240 firm · client actions 0/162 firm"
export function summary(c: Counts): string {
  const firm = (t: { firm: number; rough: number }) => `${t.firm}/${t.firm + t.rough} firm`;
  const n = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
  return [n(c.errors, "error"), n(c.gaps, "gap"), ...(c.behaviors ? [`behaviors ${firm(c.behaviors)}`] : []), ...(c.clientActions ? [`client actions ${firm(c.clientActions)}`] : [])].join(" · ");
}
