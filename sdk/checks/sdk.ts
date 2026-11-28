// The SDK's own checks: Bind and the hooks (Read and Check are covered by parity.ts).
// Run: node sdk/checks/sdk.ts
import { cpSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { readProject, check, bindOperations, bindClientActions, enforce, type Architecture } from "../index.ts";

const example = join(dirname(fileURLToPath(import.meta.url)), "../../skills/operbe/example");
let pass = 0, fail = 0;
const ok = (what: string, cond: boolean) => { cond ? pass++ : (fail++, console.log(`FAIL ${what}`)); };
const world = () => { const d = mkdtempSync(join(tmpdir(), "operbe-sdk-")); cpSync(example, d, { recursive: true }); return d; };

const p = readProject(example);
const names = p.operations.map((o) => o.name);

// Bind, operations.
{
  const all = bindOperations(p, Object.fromEntries(names.map((n) => [n, () => n])));
  ok("every operation bound: no errors, no gaps", !all.errors.length && !all.gaps.length && all.bound.size === names.length);
  const b = all.bound.get("archive-conversation")!;
  ok("the facts come from the record", b.record.class === "change" && b.record.facts.risk === "changes" && b.record.facts.takenBackBy === "unarchive-conversation" && b.record.facts.safeToRepeat === true);
  ok("the handler is the one given", b.handler() === "archive-conversation");
  const some = bindOperations(p, { "archive-conversation": 1, "fly-away": 2 });
  ok("a handler with no record is an error", some.errors.some((e) => e.includes("'fly-away'")));
  ok("a record with no handler is a gap, not an error", some.gaps.length === names.length - 1 && !some.errors.some((e) => e.includes("list-conversations")));
  let threw = false; try { enforce(some, "refuse"); } catch { threw = true; }
  ok("refuse throws on an error", threw);
  const warned: string[] = []; enforce(some, "warn", (m) => warned.push(m));
  ok("warn hands each error on and goes on", warned.length === 1 && warned[0].includes("fly-away"));
  ok("a map works as well as an object", bindOperations(p, new Map([["archive-conversation", 1]])).bound.size === 1);
}

// Bind, client actions, per UI.
{
  const acts = p.clientActions.map((a) => a.name);
  const phone = bindClientActions(p, "phone", Object.fromEntries(acts.map((n) => [n, true])));
  ok("every client action bound on the phone", !phone.errors.length && phone.bound.size === acts.length);
  ok("the record names the behavior; the code doesn't", phone.bound.get("archive-conversation")!.record.behaviors.includes("B-0001"));
  ok("an unknown UI is an error", bindClientActions(p, "watch", {}).errors.length === 1);
  ok("an unknown client action is an error", bindClientActions(p, "phone", { "fly-away": 1 }).errors.length === 1);
  const d = world(), f = join(d, "client-actions/start-retitle.md");
  writeFileSync(f, readFileSync(f, "utf8").replace(/^applies-to: .*$/m, "applies-to: [desktop]"));
  const q = readProject(d);
  ok("a client action that doesn't apply to the UI is an error", bindClientActions(q, "phone", { "start-retitle": 1 }).errors.some((e) => e.includes("doesn't apply to phone")));
  ok("and it isn't a gap there either", !bindClientActions(q, "phone", {}).gaps.some((g) => g.includes("start-retitle")));
}

// The hooks: an architecture's own fields and checks.
{
  const d = world(), f = join(d, "operations/archive-conversation.md");
  writeFileSync(f, readFileSync(f, "utf8").replace(/^---\n/, "---\nmycelium.cell: rooms\n"));
  ok("an undeclared architecture's field is an error", check(readProject(d)).errors.some((e) => e.includes("'mycelium.cell'")));
  const prof = join(d, "operbe.md");
  writeFileSync(prof, readFileSync(prof, "utf8").replace(/^---\n/, "---\narchitectures: [mycelium]\n"));
  const q = readProject(d);
  ok("a declared one's field passes", check(q).errors.length === 0);
  ok("the field is kept as written", q.operations.find((o) => o.name === "archive-conversation")!.head["mycelium.cell"] === "rooms");
  const cells: Architecture = {
    name: "mycelium", prefix: "mycelium",
    check: (pr, out) => { for (const o of pr.operations) { const c = o.head["mycelium.cell"]; if (c && c !== "rooms") out.errors.push(`${o.file}: no cell '${c}'`); } },
  };
  ok("an architecture's check runs with operbe's", check(q, { architectures: [cells] }).errors.length === 0);
  writeFileSync(f, readFileSync(f, "utf8").replace("mycelium.cell: rooms", "mycelium.cell: attic"));
  ok("and reports what it finds", check(readProject(d), { architectures: [cells] }).errors.some((e) => e.includes("no cell 'attic'")));
}

console.log(`sdk: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
