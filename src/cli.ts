#!/usr/bin/env node
// The operbe command line. Its output and exit codes are API (formats.md, "The command line"):
//   0  no errors (gaps never fail)
//   1  the project has errors
//   2  the command itself was wrong (unknown command or option)
import { check, counts, summary } from "./check.ts";
import { formatFinding, sortFindings } from "./findings.ts";
import { read } from "./read.ts";
import { folderSource } from "./source.ts";

const USAGE = "usage: operbe check [root] [--json]";
const [cmd, ...args] = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith("--")), roots = args.filter((a) => !a.startsWith("--"));
const fail = (msg: string): never => { console.error(`${msg}\n${USAGE}`); process.exit(2); };

if (cmd !== "check") fail(cmd ? `unknown command '${cmd}'` : "no command");
for (const f of flags) if (f !== "--json") fail(`unknown option '${f}'`);
if (roots.length > 1) fail("one project root at most");

const m = read(folderSource(roots[0] ?? "."));
const findings = sortFindings(check(m)), c = counts(m, findings);
if (flags.includes("--json")) console.log(JSON.stringify({ findings, counts: c }, null, 2));
else { for (const f of findings) console.log(formatFinding(f)); console.log(summary(c)); }
// exitCode, not exit(): exit() would cut off output still queued for a pipe (anything past 64 KB).
process.exitCode = c.errors ? 1 : 0;
