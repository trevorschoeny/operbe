// rc.3: front ends, groups, actions, and the rules between behaviors and actions, on the example
// project in memory. Run: node test/front-ends.ts (after build).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check, describe, diff, read, reconcile, renderIndex, type Finding } from "../dist/index.js";
import { mem } from "./mem.ts";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(repo, "conformance/describe/example/project");
const files = (): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (pre: string) => { for (const f of readdirSync(join(base, pre))) { const p = pre ? `${pre}/${f}` : f; if (statSync(join(base, p)).isDirectory()) walk(p); else out[p] = readFileSync(join(base, p), "utf8"); } };
  walk("");
  return out;
};
const edit = (fs: Record<string, string>, p: string, f: (t: string) => string) => { const t = fs[p] ?? "", n = f(t); assert.notEqual(n, t, `no edit to ${p}`); fs[p] = n; return fs; };
const lines = (fs: Record<string, string>, rule?: string) => check(read(mem(fs))).filter((f: Finding) => !rule || f.rule === rule).map((f: Finding) => `${f.level} ${f.rule} ${f.record ?? f.file}: ${f.message}`);
const has = (got: string[], want: string) => assert.ok(got.includes(want), `expected\n  ${want}\nin\n  ${got.join("\n  ")}`);

// The example: no errors, and the gaps it is meant to show (B-0004 is described only on the phone).
assert.deepEqual(lines(files()).filter((l) => l.startsWith("error")), []);
has(lines(files()), "gap operbe/action-missing B-0004: B-0004 'Rename a conversation' describes no action on desktop");
has(lines(files()), "gap operbe/action-missing B-0004: B-0004 'Rename a conversation' describes no action on mcp");

// Old names give one clear error naming the new one, never "unknown field".
{
  const fs = edit(files(), "operbe.md", (t) => t.replace("front-ends:", "uis:").replace("actions: actions", "client-actions: actions"));
  edit(fs, "behaviors/B-0002.md", (t) => t.replace("actions: none", "client-actions: none"));
  fs["client-actions/old.md"] = "---\nname: old-thing\n---\n";
  const got = lines(fs);
  for (const w of ["error operbe/renamed operbe.md: 'uis' was renamed 'front-ends' in operbe 1.0.0-rc.3; write 'front-ends:'",
    "error operbe/renamed operbe.md: 'client-actions' was renamed 'actions' in operbe 1.0.0-rc.3; write 'actions:'",
    "error operbe/renamed B-0002: 'client-actions' was renamed 'actions' in operbe 1.0.0-rc.3; write 'actions:'"]) has(got, w);
  assert.ok(got.some((l) => l.startsWith("error operbe/renamed client-actions: the folder 'client-actions' was renamed 'actions'")));
  assert.ok(!got.some((l) => /unknown-field|missing header field 'front-ends'/.test(l)), got.join("\n"));
  // A project that names its folder client-actions on purpose isn't told to rename it.
  const kept = files();
  for (const p of Object.keys(kept)) if (p.startsWith("actions/")) { kept[p.replace("actions/", "client-actions/")] = kept[p]; delete kept[p]; }
  edit(kept, "operbe.md", (t) => t.replace("actions: actions", "actions: client-actions"));
  assert.deepEqual(lines(kept, "operbe/renamed"), []);
}

// Groups: a map; a group stands for its front ends in applies-to; its own mistakes are errors.
{
  const m = read(mem(files()));
  assert.deepEqual(m.frontEnds, ["phone", "desktop", "mcp"]);
  assert.deepEqual({ ...m.groups }, { screens: ["phone", "desktop"] });
  const body = describe(m, check(m)).body as any;
  assert.deepEqual({ ...body.profile.groups }, { screens: ["phone", "desktop"] });
  assert.deepEqual(body.profile["operations-offered-on"], ["api"]);
  assert.match(renderIndex(m), /\| B-0003 \| Archived looks dimmed \| {2}\| {2}\| n\/a \|/);   // screens: owed on phone and desktop only
  const bad = (to: string) => lines(edit(files(), "operbe.md", (t) => t.replace("  screens: [phone, desktop]", to)), "operbe/groups");
  assert.deepEqual(bad("  screens: [phone, watch]"), ["error operbe/groups operbe.md: group 'screens' names 'watch', which is not a front end in operbe.md"]);
  assert.deepEqual(bad("  screens: [phone]\n  mcp: [desktop]"), ["error operbe/groups operbe.md: group 'mcp' has the name of a front end; name it something else"]);
  assert.deepEqual(bad("  screens: [phone]\n  all: [desktop]"), ["error operbe/groups operbe.md: group 'all' has the name of 'all'; name it something else"]);
  // `groups: x` isn't the map; an indented line anywhere else is a header-line error, as before.
  assert.equal(lines(edit(files(), "operbe.md", (t) => t.replace("groups:\n  screens: [phone, desktop]", "groups: [phone]")), "operbe/groups").length, 1);
  assert.equal(lines(edit(files(), "operbe.md", (t) => t.replace("groups:\n", "groups: x\n")), "operbe/header-line").length, 1);
  assert.equal(lines(edit(files(), "behaviors/B-0001.md", (t) => t.replace("form: 1\n", "form: 1\n  x: [a]\n")), "operbe/header-line").length, 1);
  // A group used as an item of an applies-to list; a name that is neither is an error.
  assert.deepEqual(lines(edit(files(), "behaviors/B-0003.md", (t) => t.replace("applies-to: screens", "applies-to: [screens, mcp]")), "operbe/applies-to"), []);
  assert.deepEqual(lines(edit(files(), "behaviors/B-0003.md", (t) => t.replace("applies-to: screens", "applies-to: tablets")), "operbe/applies-to"),
    ["error operbe/applies-to B-0003: applies-to names 'tablets', which is not a front end or a group in operbe.md"]);
}

// An action applies no wider than the behaviors that describe it, taken together.
{
  const fs = edit(files(), "behaviors/B-0004.md", (t) => t.replace("applies-to: all", "applies-to: [desktop]"));
  assert.deepEqual(lines(fs, "operbe/action-wider"), ["error operbe/action-wider start-retitle: start-retitle applies to phone, but no behavior that describes it does"]);
  edit(fs, "actions/start-retitle.md", (t) => t.replace("behaviors: [B-0004]", "behaviors: [B-0004, B-0001]"));   // B-0001 applies to all
  assert.deepEqual(lines(fs, "operbe/action-wider"), []);
}

// A behavior with no action: one gap, whatever its status (a show included), not one per front end.
{
  const fs = files();
  delete fs["actions/show-conversations.md"];
  for (const p of ["phone", "desktop", "mcp"]) edit(fs, `behaviors/coverage/${p}.md`, (t) => t.replace(/^\| show-conversations .*\n/m, ""));
  assert.deepEqual(lines(fs, "operbe/action-missing").filter((l) => l.includes("B-0005")),
    ["gap operbe/action-missing B-0005: B-0005 'The two lists' describes no action; name it in an action's behaviors, or mark it 'actions: none'"]);
  // Opting out is written down: `actions: none`, a not-here line, or retiring the behavior.
  assert.deepEqual(lines(edit(structuredClone(fs), "behaviors/B-0005.md", (t) => t.replace("replaced-by:", "replaced-by:\nactions: none")), "operbe/action-missing").filter((l) => l.includes("B-0005")), []);
  const nh = edit(files(), "behaviors/coverage/desktop.md", (t) => t + "| B-0004 | not-here | | Not on the desktop. Decided by the designer. |\n");
  assert.deepEqual(lines(nh, "operbe/action-missing"), ["gap operbe/action-missing B-0004: B-0004 'Rename a conversation' describes no action on mcp"]);
  // A retired action describes nothing any more.
  const retired = edit(files(), "actions/start-retitle.md", (t) => t.replace("status: firm", "status: retired").replace("replaced-by:", "replaced-by: show-conversations"));
  has(lines(retired, "operbe/action-missing"), "gap operbe/action-missing B-0004: B-0004 'Rename a conversation' describes no action; name it in an action's behaviors, or mark it 'actions: none'");
  // A project that keeps no actions isn't asked for any.
  assert.deepEqual(lines(edit(files(), "operbe.md", (t) => t.replace("actions: actions\n", "")), "operbe/action-missing"), []);
}

// A front end added later shows gaps until it is covered; an empty coverage file is a gap too.
{
  const fs = edit(files(), "operbe.md", (t) => t.replace("front-ends: [phone, desktop, mcp]", "front-ends: [phone, desktop, mcp, cli]"));
  const got = lines(fs);
  has(got, "gap operbe/coverage-missing behaviors/coverage/cli.md: no coverage file for this front end yet");
  for (const id of ["B-0001", "B-0005"]) assert.ok(!got.some((l) => l.startsWith(`gap operbe/action-missing ${id}`)), "described on cli: their actions apply to all");
  has(got, "gap operbe/action-missing B-0004: B-0004 'Rename a conversation' describes no action on cli");
  fs["behaviors/coverage/cli.md"] = "# Coverage: cli\n\n| id | value | form | note |\n|---|---|---|---|\n";
  has(lines(fs), "gap operbe/coverage-missing behaviors/coverage/cli.md: this front end's coverage file has no lines yet");
  fs["behaviors/coverage/cli.md"] += "| B-0001 | honours | 1 | |\n";
  has(lines(fs), "gap operbe/not-built archive-conversation: action 'archive-conversation' is firm and not yet built");   // a firm action, now owed on cli
  assert.ok(!lines(fs).some((l) => l.includes("cli.md: this front end's coverage file has no lines yet")));
}

// diff: a front end added or removed, and a group's front ends changed (a warning: what its behaviors apply to changed).
{
  const D = (fs: Record<string, string>) => { const m = read(mem(fs)); return describe(m, check(m)); };
  const kinds = (a: Record<string, string>, b: Record<string, string>) => diff(D(a), D(b)).filter((c) => c.kind.startsWith("profile.")).map((c) => `${c.level} ${c.kind} ${c.field}`);
  const wider = edit(files(), "operbe.md", (t) => t.replace("front-ends: [phone, desktop, mcp]", "front-ends: [phone, desktop, mcp, web]").replace("screens: [phone, desktop]", "screens: [phone, desktop, web]"));
  assert.deepEqual(kinds(files(), wider), ["info profile.front-end-added web", "warning profile.group-changed screens"]);
  assert.deepEqual(kinds(wider, files()), ["warning profile.front-end-removed web", "warning profile.group-changed screens"]);
  // A new group is info: nothing could name it before. Found on fake repos (adopting showed a warning).
  const noGroup = edit(files(), "operbe.md", (t) => t.replace("groups:\n  screens: [phone, desktop]\n", "").replace("applies-to: screens", "applies-to: [phone, desktop]"));
  edit(noGroup, "behaviors/B-0003.md", (t) => t.replace("applies-to: screens", "applies-to: [phone, desktop]"));
  assert.deepEqual(kinds(noGroup, files()), ["info profile.group-changed screens"]);
  // An empty coverage file appearing is info, not the catch-all (found on fake repos).
  const withCli = edit(files(), "operbe.md", (t) => t.replace("front-ends: [phone, desktop, mcp]", "front-ends: [phone, desktop, mcp, cli]"));
  const covered = { ...withCli, "behaviors/coverage/cli.md": "# Coverage: cli\n\n| id | value | form | note |\n|---|---|---|---|\n" };
  assert.deepEqual(diff(D(withCli), D(covered)).filter((c) => !c.kind.startsWith("finding.")).map((c) => `${c.level} ${c.kind} ${c.field}`), ["info coverage.file-added cli"]);
}

// reconcile: actions by front end, a group counting as its front ends.
{
  const m = read(mem(edit(files(), "actions/start-retitle.md", (t) => t.replace("applies-to: [phone]", "applies-to: screens"))));
  const unbuilt = (fe: string) => reconcile(m, { kind: "action", frontEnd: fe, names: [] }).map((f) => f.record).sort();
  assert.deepEqual(unbuilt("desktop"), ["archive-conversation", "show-conversations", "start-retitle", "unarchive-conversation"]);
  assert.deepEqual(unbuilt("mcp"), ["archive-conversation", "show-conversations", "unarchive-conversation"]);
}

// The command line: the old names say what they became, and exit 2.
{
  const op = (...a: string[]) => spawnSync(process.execPath, [join(repo, "dist/cli.js"), ...a], { encoding: "utf8" });
  const said = (r: ReturnType<typeof op>, re: RegExp) => { assert.equal(r.status, 2); assert.match(r.stderr, re); };
  said(op("reconcile", base, "--kind", "action", "--ui", "phone", "--names", "-"), /--ui was renamed --front-end/);
  said(op("reconcile", base, "--kind", "client-action", "--front-end", "phone", "--names", "-"), /--kind client-action was renamed --kind action/);
  said(op("new", "client-action", "x-y", base), /client-action was renamed action/);
  const tmp = mkdtempSync(join(tmpdir(), "operbe-fe-"));
  try {
    cpSync(base, tmp, { recursive: true });
    renameSync(join(tmp, "actions"), join(tmp, "client-actions"));
    const r = op("check", tmp);
    assert.equal(r.status, 1); assert.match(r.stdout, /client-actions: error operbe\/renamed: the folder 'client-actions' was renamed 'actions'/);
    writeFileSync(join(tmp, "names"), "archive-conversation\n");
    assert.equal(op("reconcile", base, "--kind", "action", "--front-end", "mcp", "--names", join(tmp, "names")).status, 0);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
console.log("front-ends: ok");
