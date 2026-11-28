// operbe SDK, part 2: Check. The model in, findings out.
//
// It does what skills/operbe/scripts/check.py does, rule for rule and message for message, so
// the two can be run on the same projects until they agree (checks/parity.ts); then check.py can
// go. Errors fail the check; gaps are information and never fail it.
//
// Architectures add their own checks through `architectures` (the hooks, part 4). They run after
// operbe's own, on the same model.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { isDir, type Project, type Record_ } from "./read.ts";

export interface Findings { errors: string[]; gaps: string[] }
// What check found, plus the coverage table it built (id -> ui -> value), which --write prints.
export interface Report extends Findings { coverage: Record<string, Record<string, string>> }

// An architecture: something that builds on operbe (cells and doors, for example) and checks its
// own part of a project. `prefix` is the header-field prefix it owns: "mycelium" owns "mycelium.cell".
export interface Architecture { name: string; prefix?: string; check?: (p: Project, out: Findings) => void }

const CLASSES = ["query", "change", "signal"];
const REASONS = ["", "side-effect", "different-right", "together", "restricted-state", "intent"];
const RISKS = ["reads", "changes", "destroys", "changes-rights"];
const BATCH = ["none", "all-or-nothing", "per-item"];
const STATUSES = ["rough", "firm", "retired"];
const COVER = ["honours", "differs", "limited", "not-here"];
const B_REQUIRED = ["Statement", "Examples", "Changes"];
const B_OPTIONAL = ["Flow", "Appears when", "Usable when", "Undo", "Differs on"];
const A_CLASSES = ["show", "prepare", "do"];
const A_RESULTS = ["done", "refused", "waiting", "started", "unknown"];
const NAME = /^[a-z0-9]+(-[a-z0-9]+)+$/;

// Messages name lists the way check.py prints them (Python's own list form), so the two match.
const py = (xs: string[]) => `[${xs.map((x) => `'${x}'`).join(", ")}]`;
const sorted = (xs: string[]) => [...xs].sort();
const whole = (v: unknown) => typeof v === "string" && /^[0-9]+$/.test(v);
const s = (v: unknown) => (typeof v === "string" ? v : "");
const has = (r: Record_, sec: string) => !!r.sections[sec];
const lines = (text: string, re: RegExp) => [...text.matchAll(re)].map((m) => m[1].trim());

export function check(p: Project, opts: { architectures?: Architecture[] } = {}): Report {
  const out: Findings = { errors: [], gaps: [] };
  const err = (where: string, msg: string) => out.errors.push(`${where}: ${msg}`);
  const gap = (msg: string) => out.gaps.push(msg);
  const need = (r: Record_, keys: string[]) => { for (const k of keys) if (!(k in r.head)) err(r.file, `missing header field '${k}'`); };
  const asList = (r: Record_, key: string): string[] => {
    const v = r.head[key];
    if (Array.isArray(v)) return v;
    if (key in r.head) err(r.file, `${key} must be a list: [a, b]`);
    return [];
  };
  const unreadable = (r: Record_) => { if (!r.readable) err(r.file.split("/").pop()!, "no header between --- lines"); return !r.readable; };
  const appliesOk = (r: Record_) => {
    const a = r.head["applies-to"];
    if (a === "all") return;
    if (!Array.isArray(a) || !a.length) return err(r.file, "applies-to must be 'all' or a list of UIs");
    for (const u of a) if (!p.uis.includes(u)) err(r.file, `applies-to names '${u}', which is not a UI in operbe.md`);
  };
  const formOk = (r: Record_) => { if (!whole(r.head.form) || Number(r.head.form) < 1) err(r.file, "form must be a whole number, 1 or more"); };
  const replacedOk = (r: Record_, status: unknown, what: string) => {
    if (status === "retired" && !r.head["replaced-by"]) err(r.file, `a retired ${what} must say what replaced it`);
    if (status !== "retired" && r.head["replaced-by"]) err(r.file, `replaced-by is only for a retired ${what}`);
  };
  const orderOk = (r: Record_, order: string[]) => {
    const rank = (t: string) => (order.includes(t) ? order.indexOf(t) : 99);
    if (r.titles.join("\u0000") !== [...r.titles].sort((a, b) => rank(a) - rank(b)).join("\u0000")) err(r.file, "sections are out of order");
  };

  // The profile.
  unreadable(p.profile);
  need(p.profile, ["operbe", "operations", "behaviors", "uis"]);
  for (const sec of ["Decisions", "Known deviations"]) if (!(sec in p.profile.sections)) err("operbe.md", `missing section '${sec}'`);
  const { operations: opsDir, behaviors: behDir } = p.folders;
  for (const d of [opsDir, behDir]) if (!isDir(d)) err("operbe.md", `the folder '${d.split("/").pop()}' it names does not exist`);
  let actions = true;
  if (p.folders.clientActions !== null) {
    const a = p.folders.clientActions;
    if (!a) { err("operbe.md", "client-actions is empty; name the folder, or remove the line"); actions = false; }
    else if ([resolve(opsDir), resolve(behDir)].includes(resolve(a))) { err("operbe.md", "client-actions must be a folder of its own"); actions = false; }
    else if (!isDir(a)) err("operbe.md", `the folder '${a.split("/").pop()}' it names does not exist`);
  } else actions = false;

  // 1. Operations.
  const ops = new Map<string, string>();                         // name -> class
  for (const o of p.operations) {
    if (unreadable(o)) { ops.set("", ""); continue; }
    const h = o.head, w = o.file;
    need(o, ["name", "class"]);
    if (o.name !== o.stem) err(w, `name '${o.name}' doesn't match the file name`);
    if (!NAME.test(o.name)) err(w, "name must be lowercase words joined by hyphens: a verb, then the thing");
    ops.set(o.name, s(h.class));
    if (!CLASSES.includes(s(h.class))) err(w, `class must be one of ${py(sorted(CLASSES))}`);
    if (o.stub) continue;
    need(o, ["needs", "safe-to-repeat", "taken-back-by", "risk", "many-at-once"]);
    if (!REASONS.includes(s(h["named-because"] ?? ""))) err(w, `named-because must be empty or one of ${py(sorted(REASONS.filter(Boolean)))}`);
    if (h["named-because"] && h.class !== "change") err(w, "only a change can be named-because");
    if (h["safe-to-repeat"] !== "yes" && h["safe-to-repeat"] !== "no") err(w, "safe-to-repeat must be yes or no");
    if (!RISKS.includes(s(h.risk))) err(w, `risk must be one of ${py(sorted(RISKS))}`);
    if (h.class === "query" && h.risk !== "reads") err(w, "a query's risk is always 'reads'");
    if (!BATCH.includes(s(h["many-at-once"]))) err(w, `many-at-once must be one of ${py(sorted(BATCH))}`);
    for (const sec of ["Sentence", "Holds only if"]) if (!has(o, sec)) err(w, `missing or empty section '${sec}'`);
  }
  for (const o of p.operations) {                                // taken-back-by must point at something real
    const t = s(o.head["taken-back-by"]);
    if (t && t !== "nothing" && t !== "itself" && !ops.has(t)) err(o.file, `taken-back-by '${t}' is not an operation`);
  }

  // 2. Behaviors.
  interface B { callable: boolean; changes: boolean; name: string; status: string; form: number; uis: string[] }
  const behaviors = new Map<string, B>(), seenNames = new Map<string, string>();
  for (const b of p.behaviors) {
    if (unreadable(b)) continue;
    const h = b.head, w = b.file;
    need(b, ["id", "name", "status", "form", "applies-to", "operations"]);
    if (b.id !== b.stem) err(w, `id '${b.id}' doesn't match the file name`);
    if (!/^B-\p{Nd}+$/u.test(b.id)) err(w, "id must be B- and a number");
    if (!b.name) err(w, "name is empty");
    if (seenNames.has(b.name)) err(w, `name '${b.name}' is already used by ${seenNames.get(b.name)}`);
    seenNames.set(b.name, b.id);
    if (!STATUSES.includes(s(h.status))) err(w, `status must be one of ${py(sorted(STATUSES))}`);
    formOk(b);
    appliesOk(b);
    const bOps = asList(b, "operations");
    for (const o of bOps) if (!ops.has(o)) err(w, `operation '${o}' is not in the operation list`);
    replacedOk(b, h.status, "behavior");
    for (const sec of B_REQUIRED) if (!has(b, sec)) err(w, `missing or empty section '${sec}'`);
    for (const t of b.titles) if (![...B_REQUIRED, ...B_OPTIONAL].includes(t)) err(w, `section '${t}' is not allowed`);
    orderOk(b, ["Statement", ...B_OPTIONAL, "Examples", "Changes"]);
    const examples = (b.sections["Examples"] ?? "").match(/^- /gm)?.length ?? 0;
    if (h.status === "firm" && examples < 2) err(w, "a firm behavior needs at least two examples");
    behaviors.set(b.id, {
      callable: h["client-actions"] !== "none", changes: bOps.some((o) => ["change", "signal"].includes(ops.get(o) ?? "")),
      name: b.name, status: s(h.status), form: b.form, uis: h["applies-to"] === "all" ? p.uis : Array.isArray(h["applies-to"]) ? h["applies-to"] : [],
    });
  }
  for (const b of p.behaviors) { const r = s(b.head["replaced-by"]); if (r && !behaviors.has(r)) err(b.file, `replaced-by '${r}' is not a behavior`); }

  // 3. Client actions, if the project keeps them.
  interface A { status: string; cls: string; behaviors: string[]; form: number; uis: string[] }
  const acts = new Map<string, A>();
  if (actions && isDir(p.folders.clientActions!)) {
    for (const a of p.clientActions) {
      if (unreadable(a)) continue;
      const h = a.head, w = a.file;
      need(a, ["name", "class", "status", "form", "behaviors", "operations", "available-when", "applies-to"]);
      if (a.name !== a.stem) err(w, `name '${a.name}' doesn't match the file name`);
      if (!NAME.test(a.name)) err(w, "name must be lowercase words joined by hyphens: a verb, then the thing");
      const cls = s(h.class), status = s(h.status);
      if (!A_CLASSES.includes(cls)) err(w, `class must be one of ${py(sorted(A_CLASSES))}`);
      if (!STATUSES.includes(status)) err(w, `status must be one of ${py(sorted(STATUSES))}`);
      const behs = asList(a, "behaviors");
      if (!behs.length) err(w, "a client action must name at least one behavior it carries out");
      for (const b of behs) {
        const known = behaviors.get(b);
        if (!known) err(w, `behavior '${b}' is not in the behavior list`);
        else if (known.status === "retired" && status !== "retired") err(w, `behavior '${b}' is retired`);
        else if (!known.callable) err(w, `behavior '${b}' says 'client-actions: none', but this action carries it out`);
      }
      const used = asList(a, "operations");
      for (const o of used) if (!ops.has(o)) err(w, `operation '${o}' is not in the operation list`);
      const sends = used.filter((o) => ["change", "signal"].includes(ops.get(o) ?? ""));
      const local = h.local === "yes", because = s(h["show-because"]).trim();
      // The class must not lie: a show sends only queries, unless the project decided the change is
      // a consequence the person already agreed to, and says so in show-because.
      if (cls === "show" && sends.length && !because) err(w, `a show may send only queries, but lists ${py(sends)}; if the project decided this change is already agreed to, say why in 'show-because'`);
      if (h["show-because"] && !(cls === "show" && sends.length)) err(w, "'show-because' is only for a show that lists a change");
      if (cls === "do" && !sends.length && !local) err(w, "a do must list at least one operation that is a change or a signal, or say 'local: yes'");
      if (local && cls !== "do") err(w, "'local: yes' is only for a do");
      if (cls === "prepare" && sends.length) gap(`${w}: a prepare that lists ${py(sends)}; make sure nobody else can see or is bound by what it sends`);
      if (!h["available-when"]) err(w, "available-when is empty; write 'always' if there is no condition");
      formOk(a);
      appliesOk(a);
      replacedOk(a, status, "client action");
      for (const sec of ["Sentence", "Result"]) if (!has(a, sec)) err(w, `missing or empty section '${sec}'`);
      const order = ["Sentence", "Inputs", "Unavailable", "Result"];
      for (const t of a.titles) if (!order.includes(t)) err(w, `section '${t}' is not allowed`);
      orderOk(a, order);
      const braces = new Set([...(a.sections["Sentence"] ?? "").matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]));   // every input stated, none hidden
      const stated = new Set(lines(a.sections["Inputs"] ?? "", /^- ([^:\n]+):/gm));
      for (const x of sorted([...braces].filter((x) => !stated.has(x)))) err(w, `input '{${x}}' in the sentence has no line under Inputs`);
      for (const x of sorted([...stated].filter((x) => !braces.has(x)))) err(w, `Inputs lists '${x}', which is not in the sentence`);
      const kinds = lines(a.sections["Result"] ?? "", /^- ([^:\n]+):/gm);
      for (const k of kinds) if (!A_RESULTS.includes(k)) err(w, `result '${k}' must be one of ${py(sorted(A_RESULTS))}`);
      if (a.sections["Result"] && !kinds.includes("done")) err(w, "Result must say what 'done' reports");
      acts.set(a.name, { status, cls, behaviors: behs, form: a.form, uis: h["applies-to"] === "all" ? p.uis : Array.isArray(h["applies-to"]) ? h["applies-to"] : [] });
    }
    for (const a of p.clientActions) { const r = s(a.head["replaced-by"]); if (r && !acts.has(r)) err(a.file, `replaced-by '${r}' is not a client action`); }
    const carried = new Set([...acts.values()].filter((a) => a.status !== "retired").flatMap((a) => a.behaviors));
    for (const [id, b] of behaviors)                             // a firm behavior that sends something should be callable, or say why not
      if (b.status === "firm" && b.changes && b.callable && !carried.has(id))
        gap(`client actions: ${id} '${b.name}' is firm, sends a change or a signal, and no client action carries it out (or mark it 'client-actions: none')`);
  }

  // 4. Coverage.
  const table = new Map<string, string>();                       // "id\u0000ui" -> value
  const key = (id: string, ui: string) => `${id}\u0000${ui}`;
  for (const ui of p.uis) {
    const w = `behaviors/coverage/${ui}.md`, cov = p.coverage[ui];
    if (!cov) { gap(`${w}: no coverage file for this UI yet`); continue; }
    for (const { cells } of cov) {
      const first = cells[0], known = behaviors.has(first) || acts.has(first);
      if (!known && !/^B-\p{Nd}+$/u.test(first) && !(acts.size && NAME.test(first))) continue;   // headers, totals, notes
      if (cells.length < 4) { err(w, `${first}: a coverage line has four cells: id, value, form, note`); continue; }
      const [id, value, form, note] = cells;
      if (!known) { err(w, `${id} is not a behavior` + (acts.size ? " or a client action" : "")); continue; }
      const b = behaviors.get(id) ?? acts.get(id)!;
      if (table.has(key(id, ui))) err(w, `${id} has more than one line`);
      if (!b.uis.includes(ui)) err(w, `${id} doesn't apply to ${ui}`);
      if (!COVER.includes(value)) err(w, `${id}: value must be one of ${py(sorted(COVER))}`);
      if (["differs", "limited", "not-here"].includes(value) && !note) err(w, `${id}: '${value}' needs a note`);
      if (value !== "not-here") {
        if (!whole(form)) err(w, `${id}: '${value}' needs the form it was built against`);
        else if (Number(form) > b.form) err(w, `${id}: form ${form} is newer than the record (form ${b.form})`);
        else if (Number(form) < b.form) gap(`${w}: ${id} was built against form ${form}; the record is now form ${b.form}`);
      }
      if (value === "differs") gap(`${w}: ${id} differs (${note})`);
      table.set(key(id, ui), value);
    }
  }
  for (const [id, b] of behaviors)                               // the forward check
    if (b.status === "firm") for (const ui of b.uis) if (!table.has(key(id, ui))) gap(`${ui}: ${id} '${b.name}' is firm and not yet built`);
  for (const [name, a] of acts)                                  // every UI offers each firm client action, or says why not
    for (const ui of a.uis) {
      if (!existsSync(join(behDir, "coverage", `${ui}.md`))) continue;
      if (!table.has(key(name, ui))) { if (a.status === "firm") gap(`${ui}: client action '${name}' is firm and not yet built`); }
      else if (table.get(key(name, ui)) !== "not-here")
        for (const id of a.behaviors)                            // an action built ahead of the behavior it carries out
          if (behaviors.get(id)?.uis.includes(ui) && !table.has(key(id, ui))) gap(`${ui}: client action '${name}' is built, but ${id} which it carries out has no coverage line`);
    }

  // 5. Architectures (the hooks). A dotted header field belongs to an architecture: its prefix
  // must be one the project declares in operbe.md (`architectures: [mycelium]`), so a typo can't
  // pass as somebody else's field. Then each architecture the host supplied runs its own checks.
  const declared = Array.isArray(p.profile.head.architectures) ? p.profile.head.architectures : [];
  for (const r of [...p.operations, ...p.behaviors, ...p.clientActions])
    for (const k of Object.keys(r.head)) if (k.includes(".") && !declared.includes(k.split(".")[0]))
      err(r.file, `'${k}' belongs to an architecture '${k.split(".")[0]}' that operbe.md doesn't declare under 'architectures'`);
  for (const a of opts.architectures ?? []) a.check?.(p, out);

  const coverage: Record<string, Record<string, string>> = {};
  for (const [k, v] of table) { const [id, ui] = k.split("\u0000"); (coverage[id] ??= {})[ui] = v; }
  return { ...out, coverage };
}

