// operbe SDK, part 3: Bind. Code says what implements each record, by name, and the SDK confirms
// the code and the lists match one for one. It decides nothing at runtime: it confirms the match
// and hands the host each record's facts. What the host does with them is the host's choice.
//
//   An operation crosses the membrane only if it's on the list (operbe's first rule), so a handler
//   with no record is an error. A record with no handler yet is a gap: not built, or not here.
//   A client action is bound per UI: the record must apply to that UI and not be retired. Its record
//   names the behavior it carries out (chosen when the record is made); the code never repeats it.
//   Whether the code really does what the behavior says is matched by a person or an agent.
//
// How strict to be is the host's choice, through `enforce`. Chugg only warns (Trevor, 2026-11-28),
// so a stale list never takes a running system down; refuse is there for a project that wants it.
import type { Project, Operation, ClientAction } from "./read.ts";
import type { Findings } from "./check.ts";

export interface Bound<R, H> { name: string; record: R; handler: H }
export interface Binding<R, H> extends Findings { bound: Map<string, Bound<R, H>> }

const entries = <H>(handlers: Record<string, H> | Map<string, H>) => (handlers instanceof Map ? [...handlers] : Object.entries(handlers));

export function bindOperations<H>(p: Project, handlers: Record<string, H> | Map<string, H>): Binding<Operation, H> {
  const out: Binding<Operation, H> = { errors: [], gaps: [], bound: new Map() };
  const records = new Map(p.operations.filter((o) => o.readable).map((o) => [o.name, o]));
  for (const [name, handler] of entries(handlers)) {
    const record = records.get(name);
    if (!record) { out.errors.push(`operation '${name}' has a handler but is not in the operation list`); continue; }
    out.bound.set(name, { name, record, handler });
  }
  for (const name of records.keys()) if (!out.bound.has(name)) out.gaps.push(`operation '${name}' is on the list and has no handler here`);
  return out;
}

export function bindClientActions<H>(p: Project, ui: string, handlers: Record<string, H> | Map<string, H>): Binding<ClientAction, H> {
  const out: Binding<ClientAction, H> = { errors: [], gaps: [], bound: new Map() };
  if (!p.uis.includes(ui)) { out.errors.push(`'${ui}' is not a UI in operbe.md`); return out; }
  const records = new Map(p.clientActions.filter((a) => a.readable).map((a) => [a.name, a]));
  for (const [name, handler] of entries(handlers)) {
    const record = records.get(name);
    if (!record) out.errors.push(`client action '${name}' has a handler on ${ui} but is not in the client action list`);
    else if (record.status === "retired") out.errors.push(`client action '${name}' is retired, but ${ui} still has a handler for it`);
    else if (!record.uis.includes(ui)) out.errors.push(`client action '${name}' doesn't apply to ${ui}`);
    else out.bound.set(name, { name, record, handler });
  }
  for (const [name, a] of records)
    if (a.status !== "retired" && a.uis.includes(ui) && !out.bound.has(name)) out.gaps.push(`client action '${name}' applies to ${ui} and has no handler there`);
  return out;
}

// refuse: throw if there are errors (checks, stage). warn: hand every error to `warn` and go on (main).
export function enforce<T extends Findings>(b: T, mode: "refuse" | "warn", warn: (msg: string) => void = console.warn): T {
  if (!b.errors.length) return b;
  if (mode === "refuse") throw new Error(`operbe: the code and the lists disagree:\n  ${b.errors.join("\n  ")}`);
  for (const e of b.errors) warn(`operbe: ${e}`);
  return b;
}
