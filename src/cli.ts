#!/usr/bin/env node
// The operbe command line. Its output and exit codes are API (formats.md, "The command line"):
//   0  no errors (gaps never fail)
//   1  the project has errors (check, reconcile), or a change at the --fail-on level (diff)
//   2  the command itself was wrong: an unknown command or option, a file that can't be read,
//      jj missing or a revision that doesn't name exactly one commit (--at)
//
// Never process.exit() once output is written: it cuts off what a pipe hasn't taken yet (64 KB).
// Each command sets process.exitCode and returns.
import { readFileSync, statSync } from "node:fs";
import { check, counts, summary } from "./check.ts";
import { bodyBytes, describe, parseDescription, type Description } from "./describe.ts";
import { diff, diffSummary, type Change } from "./diff.ts";
import { formatFinding, sortFindings, type Finding } from "./findings.ts";
import { renderIndex } from "./indexes.ts";
import { jcs } from "./jcs.ts";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { read, type Model } from "./read.ts";
import { reconcile } from "./reconcile.ts";
import { folderSource } from "./source.ts";

const USAGE = `usage: operbe check [root] [--at <rev>] [--json]
       operbe describe [root] [--at <rev>] [--body | --pretty]
       operbe diff <side> <side> [--root <root>] [--fail-on breaking|warning] [--json]
             a side is a description file, a project folder, or --at <rev> (the project at --root, default .)
       operbe reconcile [root] --kind operation|action [--front-end <name>] [--via <field>] --names <file|-> [--json]
       operbe index [root] [--at <rev>]
       operbe new operation|action <name> [root]
       operbe new behavior "<behavior name>" [root]
       operbe schema
--at reads a jj revision without snapshotting the working copy: --at @ is the last snapshot,
not unsaved edits since (run any jj command first to snapshot them).`;
// Usage mistakes print the usage; trouble with a file, jj or a revision prints only what went wrong.
const fail = (msg: string, usage = true): never => { console.error(usage ? `${msg}\n${USAGE}` : `operbe: ${msg}`); process.exit(2); };

// Options: --flag (on/off) or --key value. Which are allowed depends on the command.
const OPTIONS: Record<string, { flags: string[]; values: string[] }> = {
  check: { flags: ["--json"], values: ["--at"] },
  describe: { flags: ["--body", "--pretty"], values: ["--at"] },
  diff: { flags: ["--json"], values: ["--fail-on", "--root", "--at"] },
  reconcile: { flags: ["--json"], values: ["--kind", "--front-end", "--via", "--names"] },
  schema: { flags: [], values: [] },
  index: { flags: [], values: ["--at"] },
  new: { flags: [], values: [] },
};
const [cmd, ...args] = process.argv.slice(2);
// --help or -h anywhere, on any command (or alone): the usage, on stdout, exit 0.
if ([cmd, ...args].some((a) => a === "--help" || a === "-h")) { console.log(USAGE); process.exit(0); }
const allowed = OPTIONS[cmd ?? ""] ?? fail(cmd ? `unknown command '${cmd}'` : "no command");
const flags = new Set<string>(), values: Record<string, string> = {}, positional: string[] = [];
// diff's sides, in the order written: a path, or a revision (--at). --at may come twice only for diff.
const sides: ({ path: string } | { at: string })[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) { positional.push(a); sides.push({ path: a }); }
  else if (allowed.flags.includes(a)) flags.add(a);
  else if (allowed.values.includes(a)) {
    const v = args[++i] ?? fail(`${a} needs a value`);
    if (a === "--at") { if (cmd !== "diff" && values[a]) fail("--at may be given once"); sides.push({ at: v }); }
    values[a] = v;
  }
  else fail(a === "--ui" ? "--ui was renamed --front-end in operbe 1.0.0-rc.3" : `unknown option '${a}'`);
}
const most = cmd === "new" ? 3 : 1;
if (cmd === "diff" ? sides.length !== 2 : positional.length > most) fail(cmd === "diff" ? "diff takes two sides" : "one project root at most");

// The project, from its folder or (with --at) from a jj revision. jj is loaded only here, so the
// core and every command without --at run where jj isn't installed.
// A root with no operbe.md is a mistake in the command (a typo'd path), not an empty project: exit 2,
// so it never gets a digest. Only a diff side at a revision may have none: the commit before a
// project adopted operbe, whose every record is then added.
interface Loaded { model: Model; findings: Finding[]; at?: { rev: string; commit: string; change: string } }
async function load(root: string, rev?: string, empty = false): Promise<Loaded> {
  let l: Loaded;
  if (rev === undefined) {
    if (!existsSync(root)) fail(`no such folder: ${root}`, false);
    l = { model: read(folderSource(root)), findings: [] };
  } else {
    const { jjSource, JjError } = await import("./jj.ts");
    try {
      const j = jjSource(root, rev);
      l = { model: read(j.source), findings: j.findings, at: { rev: j.rev, commit: j.commit, change: j.change } };
    } catch (e) { if (e instanceof JjError) fail(e.message, false); throw e; }
  }
  if (!l.model.profile && !empty) fail(`${root} has no operbe.md${rev === undefined ? "" : ` at ${rev}`}; is it the project's root?`, false);
  return l;
}
// The jj ids go beside the output (stderr), never into it: describe --at prints exactly what
// describe prints for a plain checkout of that commit.
const tellAt = (l: Loaded) => { if (l.at) console.error(`operbe: --at ${l.at.rev} is commit ${l.at.commit}, change ${l.at.change}`); };
const findingsOf = (l: Loaded) => [...l.findings, ...check(l.model)];

if (cmd === "schema") process.stdout.write(readFileSync(new URL("../schema/description.schema.json", import.meta.url), "utf8"));

// index: the behavior index, the coverage table and the action index, printed (never committed).
else if (cmd === "index") {
  const l = await load(positional[0] ?? ".", values["--at"]);
  tellAt(l);
  process.stdout.write(renderIndex(l.model));
}

// new: a record from the template, in the folder the profile names. A behavior gets the next free
// B- number in this working copy; if a parallel change took the same number, the merge conflicts
// and the one not yet merged is renumbered.
else if (cmd === "new") {
  const [kind, name, root = "."] = positional;
  if (kind === "client-action") fail("client-action was renamed action in operbe 1.0.0-rc.3: operbe new action <name>");
  if (kind !== "operation" && kind !== "behavior" && kind !== "action") fail("new makes an operation, a behavior or an action");
  if (!name) fail(`new ${kind} needs a name`);
  if (kind !== "behavior" && !/^[a-z0-9]+(-[a-z0-9]+)+$/.test(name)) fail(`'${name}': a name is lowercase words joined by hyphens, a verb then the thing`, false);
  const m = read(folderSource(root));
  if (!m.profile) fail(`${root} has no operbe.md`, false);
  const folder = kind === "operation" ? m.folders.operations : kind === "behavior" ? m.folders.behaviors : m.folders.actions;
  if (!folder) fail("this project keeps no actions (operbe.md has no actions line)", false);
  let template = readFileSync(new URL(`../skills/operbe/templates/${kind}.md`, import.meta.url), "utf8");
  let stem = name;
  if (kind === "behavior") {
    if (m.behaviors.some((r) => r.fields.name?.value === name)) fail(`a behavior is already named '${name}'`, false);
    // The next number, at least four digits like the ones already there.
    const nums = m.behaviors.map((r) => r.stem.match(/^B-(\d+)$/)?.[1]).filter((x): x is string => !!x);
    const next = String(Math.max(0, ...nums.map(Number)) + 1).padStart(Math.max(4, ...nums.map((x) => x.length)), "0");
    stem = `B-${next}`;
    template = template.replace(/^id:.*$/m, `id: ${stem}`).replace(/^name:.*$/m, `name: ${name}`);
  } else template = template.replace(/^name:.*$/m, `name: ${name}`);
  const file = join(root, folder!, `${stem}.md`);
  if (existsSync(file)) fail(`${file} already exists`, false);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, template);
  console.log(file);
}

// describe: prints the description and exits 0 even when it holds errors; check is what fails.
//   default   the description as JCS (one line, canonical)
//   --body    exactly the bytes the digest is over, no newline: `operbe describe --body | shasum -a 256`
//   --pretty  indented, for people
else if (cmd === "describe") {
  if (flags.has("--body") && flags.has("--pretty")) fail("--body and --pretty don't go together");
  const l = await load(positional[0] ?? ".", values["--at"]);
  tellAt(l);
  const d = describe(l.model, findingsOf(l));
  process.stdout.write(flags.has("--body") ? bodyBytes(d.body) : flags.has("--pretty") ? JSON.stringify(d, null, 2) + "\n" : jcs(d) + "\n");
}

// diff: exit 1 only when --fail-on is given and a change reaches that level.
else if (cmd === "diff") {
  const failOn = values["--fail-on"];
  if (failOn !== undefined && failOn !== "breaking" && failOn !== "warning") fail("--fail-on must be breaking or warning");
  // A side is a description file (what describe printed), a project folder, or a revision.
  const side = async (s: { path: string } | { at: string }): Promise<{ d: Description; at?: Loaded["at"] }> => {
    if ("at" in s) { const l = await load(values["--root"] ?? ".", s.at, true); return { d: describe(l.model, findingsOf(l)), at: l.at }; }
    let isDir = false;
    try { isDir = statSync(s.path).isDirectory(); } catch { fail(`no such file or folder: ${s.path}`, false); }
    if (isDir) { const l = await load(s.path); return { d: describe(l.model, findingsOf(l)) }; }
    let text = "";
    try { text = readFileSync(s.path, "utf8"); } catch (e) { fail(`can't read ${s.path}: ${(e as Error).message}`, false); }
    try { return { d: parseDescription(text) }; }
    catch (e) { return fail(`${s.path} is not a description operbe can trust (${(e as Error).message})`, false); }
  };
  const a = await side(sides[0]), b = await side(sides[1]);
  let changes: Change[] = [];
  try { changes = diff(a.d, b.d); } catch (e) { fail((e as Error).message); }
  if (flags.has("--json")) {
    // jj ids, when a side came from a revision, sit beside the digests.
    const at = { ...(a.at ? { from: a.at } : {}), ...(b.at ? { to: b.at } : {}) };
    console.log(JSON.stringify({ from: a.d.digest, to: b.d.digest, ...(a.at || b.at ? { at } : {}), changes }, null, 2));
  } else {
    for (const x of [a.at, b.at]) if (x) console.error(`operbe: --at ${x.rev} is commit ${x.commit}, change ${x.change}`);
    for (const c of changes) console.log(`${c.level} ${c.kind} ${c.record}${c.field ? ` ${c.field}` : ""}: ${c.message}`);
    console.log(diffSummary(changes));
  }
  const worst = failOn === "warning" ? ["breaking", "warning"] : failOn === "breaking" ? ["breaking"] : [];
  process.exitCode = changes.some((c) => worst.includes(c.level)) ? 1 : 0;
}

// check and reconcile: findings, printed one per line or as JSON; exit 1 on errors.
else {
  const l = await load(positional[0] ?? ".", values["--at"]);
  tellAt(l);
  const m = l.model;
  let findings: Finding[];
  if (cmd === "check") findings = findingsOf(l);
  else {
    const kind = values["--kind"];
    if (kind === "client-action") fail("--kind client-action was renamed --kind action in operbe 1.0.0-rc.3");
    if (kind !== "operation" && kind !== "action") fail("--kind must be operation or action");
    if (kind === "action" && !values["--front-end"]) fail("--front-end is needed for actions");
    const from = values["--names"] ?? fail("--names <file|-> is needed");
    let text = "";
    try { text = readFileSync(from === "-" ? 0 : from, "utf8"); } catch (e) { fail(`can't read names from ${from}: ${(e as Error).message}`, false); }
    // Names: a JSON array of strings, or one name per line.
    let names: string[] = [];
    if (text.trim().startsWith("[")) {
      try { names = JSON.parse(text); } catch { fail(`names in ${from} start with '[' but aren't a JSON array`); }
      if (!Array.isArray(names) || names.some((n) => typeof n !== "string")) fail(`names in ${from} must be a JSON array of strings`);
    } else names = text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    findings = reconcile(m, { kind: kind as "operation" | "action", frontEnd: values["--front-end"], via: values["--via"], names });
  }
  findings = sortFindings(findings);
  // reconcile reports only its own findings, so its summary has no status counts.
  const c = cmd === "check" ? counts(m, findings) : { ...counts(m, findings), behaviors: null, actions: null };
  if (flags.has("--json")) console.log(JSON.stringify({ findings, counts: c }, null, 2));
  else { for (const f of findings) console.log(formatFinding(f)); console.log(summary(c)); }
  process.exitCode = c.errors ? 1 : 0;
}
