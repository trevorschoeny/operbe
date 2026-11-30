#!/usr/bin/env node
// The operbe command line. Its output and exit codes are API (formats.md, "The command line"):
//   0  no errors (gaps never fail)
//   1  the project has errors
//   2  the command itself was wrong (unknown command or option, a names file that can't be read)
import { readFileSync } from "node:fs";
import { check, counts, summary } from "./check.ts";
import { bodyBytes, describe } from "./describe.ts";
import { jcs } from "./jcs.ts";
import { formatFinding, sortFindings, type Finding } from "./findings.ts";
import { read } from "./read.ts";
import { reconcile } from "./reconcile.ts";
import { folderSource } from "./source.ts";

const USAGE = `usage: operbe check [root] [--json]
       operbe describe [root] [--body | --pretty]
       operbe schema
       operbe reconcile [root] --kind operation|client-action [--ui <ui>] [--via <field>] --names <file|-> [--json]`;
const fail = (msg: string): never => { console.error(`${msg}\n${USAGE}`); process.exit(2); };

// Options: --flag (on/off) or --key value. Which are allowed depends on the command.
const OPTIONS: Record<string, { flags: string[]; values: string[] }> = {
  check: { flags: ["--json"], values: [] },
  describe: { flags: ["--body", "--pretty"], values: [] },
  schema: { flags: [], values: [] },
  reconcile: { flags: ["--json"], values: ["--kind", "--ui", "--via", "--names"] },
};
const [cmd, ...args] = process.argv.slice(2);
const allowed = OPTIONS[cmd ?? ""] ?? fail(cmd ? `unknown command '${cmd}'` : "no command");
const flags = new Set<string>(), values: Record<string, string> = {}, roots: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) roots.push(a);
  else if (allowed.flags.includes(a)) flags.add(a);
  else if (allowed.values.includes(a)) values[a] = args[++i] ?? fail(`${a} needs a value`);
  else fail(`unknown option '${a}'`);
}
if (roots.length > 1) fail("one project root at most");

// schema: the JSON Schema of the description, shipped beside dist/.
if (cmd === "schema") {
  process.stdout.write(readFileSync(new URL("../schema/description.schema.json", import.meta.url), "utf8"));
}
// describe: prints the description and exits 0 even when it holds errors; check is what fails.
//   default   the description as JCS (one line, canonical)
//   --body    exactly the bytes the digest is over, no newline: `operbe describe --body | shasum -a 256`
//   --pretty  indented, for people
else if (cmd === "describe") {
  if (flags.has("--body") && flags.has("--pretty")) fail("--body and --pretty don't go together");
  const m = read(folderSource(roots[0] ?? "."));
  const d = describe(m, check(m));
  process.stdout.write(flags.has("--body") ? bodyBytes(d.body) : flags.has("--pretty") ? JSON.stringify(d, null, 2) + "\n" : jcs(d) + "\n");
}
// Never process.exit() once output is written: it cuts off what a pipe hasn't taken yet (64 KB).
else report();

// check and reconcile: findings, printed one per line or as JSON; exit 1 on errors.
function report() {
  const m = read(folderSource(roots[0] ?? "."));
  let findings: Finding[];
  if (cmd === "check") findings = check(m);
  else {
    const kind = values["--kind"];
    if (kind !== "operation" && kind !== "client-action") fail("--kind must be operation or client-action");
    if (kind === "client-action" && !values["--ui"]) fail("--ui is needed for client actions");
    const from = values["--names"] ?? fail("--names <file|-> is needed");
    let text = "";
    try { text = readFileSync(from === "-" ? 0 : from, "utf8"); } catch (e) { fail(`can't read names from ${from}: ${(e as Error).message}`); }
    // Names: a JSON array of strings, or one name per line.
    let names: string[] = [];
    if (text.trim().startsWith("[")) {
      try { names = JSON.parse(text); } catch { fail(`names in ${from} start with '[' but aren't a JSON array`); }
      if (!Array.isArray(names) || names.some((n) => typeof n !== "string")) fail(`names in ${from} must be a JSON array of strings`);
    } else names = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    findings = reconcile(m, { kind: kind as "operation" | "client-action", ui: values["--ui"], via: values["--via"], names });
  }
  findings = sortFindings(findings);
  // reconcile reports only its own findings, so its summary has no status counts.
  const c = cmd === "check" ? counts(m, findings) : { ...counts(m, findings), behaviors: null, clientActions: null };
  if (flags.has("--json")) console.log(JSON.stringify({ findings, counts: c }, null, 2));
  else { for (const f of findings) console.log(formatFinding(f)); console.log(summary(c)); }
  // exitCode, not exit(): exit() would cut off output still queued for a pipe (anything past 64 KB).
  process.exitCode = c.errors ? 1 : 0;
}
