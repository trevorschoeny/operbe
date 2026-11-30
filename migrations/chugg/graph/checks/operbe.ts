// The graph against Chugg's operation list, through operbe's reconcile.
//
// operbe's first rule: nothing crosses the membrane except an operation on the list. In the graph,
// what crosses is every general operation (the `run` call), every app operation (the `call` call)
// and every kind of look. This check loads the same layers the cases do, names every operation
// they define, and hands the names to operbe.
//
// Names: a general operation is named as it is; an app operation by its kind and verb
// (`room.send`); a look as `look.<kind>`. A record says which graph names it is with
// `chugg.op: room.send` (or a list); without one, it matches only its own name.
//
// It warns and never fails (Trevor, 2026-11-28: the code and the lists disagreeing only warns).
// Set CHUGG_SPEC to point at another copy of the Spec.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { check, folderSource, formatFinding, read, reconcile } from "operbe";
import { Graph } from "../engine/engine.ts";

const spec = process.env.CHUGG_SPEC ?? `${process.env.HOME}/Projects/Chugg/Chugg Spec`;
const model = read(folderSource(spec));

// The layers, as the agents cases put them on: Core's, then each app's.
const first = Object.values<any>(JSON.parse(readFileSync(fileURLToPath(new URL("../cases/agents.json", import.meta.url)), "utf8")).scenarios)[0].graphs[0];
const g = new Graph();
g.loadAll(first[0].layers.map((x: any) => x.layer));
for (const step of first.slice(1)) { if (step.do !== "load") break; g.loadAll(step.layers, step.by); }

// Every operation the graph lets across, under its graph name. Each kind of look the keeper
// answers (keeper.ts, the Look type) is `look.<kind>`; `looks` is only their batch, as `batch` is
// for writes, so it isn't one of them.
const LOOKS = ["look", "contents", "edges", "find", "changed", "can", "listen", "history", "as-of", "why", "reach"];
const crossing = [
  ...LOOKS.map((kind) => `look.${kind}`),
  ...Object.keys(g.general),
  ...Object.entries(g.nodules).flatMap(([kind, n]: [string, any]) => Object.keys(n.ops ?? {}).map((verb) => `${kind}.${verb}`)),
];

const listed = check(model).filter((f) => f.level === "error");
const found = reconcile(model, { kind: "operation", names: crossing, via: "chugg.op" });
const errors = found.filter((f) => f.level === "error"), gaps = found.filter((f) => f.level === "gap");

console.log(`Chugg Spec: ${model.operations.length} operations on the list; the list's own check: ${listed.length} error(s)`);
console.log(`the graph: ${crossing.length} operations cross (${Object.keys(g.general).length} general, ${crossing.length - Object.keys(g.general).length} app)`);
console.log(`reconcile: ${errors.length} disagreement(s); on the list, not in the graph: ${gaps.length}`);
const all = process.argv.includes("--all");
for (const f of all ? found : errors.slice(0, 8)) console.log(`  warn: ${formatFinding(f)}`);
if (!all && errors.length > 8) console.log(`  ... ${errors.length - 8} more (--all lists them, and the records with no code)`);
console.log("operbe: warnings only; this check never fails");
