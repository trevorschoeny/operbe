// operbe/jj and --at. Run: node test/jj.ts (after build; the repo tests need jj on PATH).
//  1. The core never loads jj: index.js's import graph doesn't reach jj.js or child_process, and the
//     whole core runs with process spawning made to throw.
//  2. On a real colocated repo (project in a subfolder): describe --at a past commit is byte for
//     byte describe of a plain checkout of it; a conflict is a finding; jj ids stay out of stdout.
//  3. Exit 2, with a clear message: no jj, not a jj repo, a revision naming several commits.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(repo, "dist"), cli = join(dist, "cli.js");
const example = join(repo, "conformance/describe/example/project");

// 1a. The static import graph from the core's entry point.
const seen = new Set<string>();
const walk = (file: string) => {
  if (seen.has(file)) return; seen.add(file);
  for (const [, spec] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)) {
    assert.notEqual(spec, "node:child_process", `${file} imports child_process`);
    if (spec.startsWith(".")) walk(join(dirname(file), spec));
  }
};
walk(join(dist, "index.js"));
assert.ok(![...seen].some((f) => f.endsWith("jj.js")), "the core reaches jj.js");

// 1b. The core at work, with spawning made to throw and no jj anywhere on PATH.
const script = `import * as o from ${JSON.stringify(join(dist, "index.js"))};
  const m = o.read(o.folderSource(${JSON.stringify(example)})), d = o.describe(m, o.check(m));
  o.diff(d, d); o.reconcile(m, { kind: "operation", names: [] }); console.log(d.digest);`;
const r = spawnSync(process.execPath, ["--require", join(repo, "test/no-spawn.cjs"), "--input-type=module", "-e", script], { encoding: "utf8", env: { PATH: "" } });
assert.equal(r.status, 0, r.stderr);
assert.equal(r.stdout.trim(), readFileSync(join(repo, "conformance/describe/example/digest"), "utf8").trim());

// 3a. No jj: exit 2 with a message saying so (PATH holds only node).
const bin = mkdtempSync(join(tmpdir(), "operbe-nojj-"));
symlinkSync(process.execPath, join(bin, "node"));
const nojj = spawnSync(join(bin, "node"), [cli, "check", example, "--at", "@"], { encoding: "utf8", env: { PATH: bin } });
assert.equal(nojj.status, 2);
assert.match(nojj.stderr, /jj isn't installed/);
rmSync(bin, { recursive: true, force: true });

if (spawnSync("jj", ["--version"]).status !== 0) { console.log("jj: core ok; repo tests skipped (jj isn't installed)"); process.exit(0); }

const run = (cwd: string, cmd: string, ...a: string[]) => execFileSync(cmd, a, { cwd, encoding: "utf8", env: { ...process.env, JJ_USER: "operbe test", JJ_EMAIL: "test@example.invalid" } });
const op = (...a: string[]) => spawnSync(process.execPath, [cli, ...a], { encoding: "utf8" });
const tmp = mkdtempSync(join(tmpdir(), "operbe-jj-"));
try {
  // A git repo holding the project in a subfolder, two commits, then colocated with jj.
  const r = join(tmp, "repo"), proj = join(r, "spec project");
  mkdirSync(r); cpSync(example, proj, { recursive: true });
  writeFileSync(join(r, "README.txt"), "not part of the project\n");
  run(r, "git", "init", "-q"); run(r, "git", "add", "-A");
  run(r, "git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "one");
  const first = run(r, "git", "rev-parse", "HEAD").trim();
  const opFile = join(proj, "operations/archive-conversation.md");
  writeFileSync(opFile, readFileSync(opFile, "utf8").replace("risk: changes", "risk: destroys"));
  run(r, "git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "two");
  run(r, "jj", "git", "init", "--colocate", "--quiet");

  // 2a. --at the first commit == the plain checkout of it (the conformance example), byte for byte.
  const at = op("describe", proj, "--at", first);
  assert.equal(at.status, 0, at.stderr);
  const plain = op("describe", example);
  assert.equal(at.stdout, plain.stdout);
  assert.equal(op("describe", proj, "--at", first, "--body").stdout, readFileSync(join(repo, "conformance/describe/example/body.json"), "utf8"));
  assert.match(at.stderr, new RegExp(`--at ${first} is commit ${first}, change [a-z]+`));   // the ids: beside, not in, the output
  assert.ok(!at.stdout.includes(first));

  // diff between two revisions: the risk change, with both commits' ids beside the changes.
  const d = JSON.parse(op("diff", "--at", first, "--at", "@", "--root", proj, "--json").stdout);
  assert.equal(d.at.from.commit, first);
  assert.ok(d.changes.some((c: any) => c.record === "archive-conversation" && c.field === "risk" && c.level === "breaking"));

  // 2b. A conflict: two children of `one` change the same line, and their merge is conflicted.
  const id = () => run(r, "jj", "log", "-r", "@", "--no-graph", "-T", "change_id");    // also snapshots the edits
  run(r, "jj", "new", first, "-m", "left", "--quiet");
  writeFileSync(opFile, readFileSync(opFile, "utf8").replace("risk: changes", "risk: changes-rights"));
  const left = id();
  run(r, "jj", "new", first, "-m", "right", "--quiet");
  writeFileSync(opFile, readFileSync(opFile, "utf8").replace("risk: changes", "risk: reads"));
  const right = id();
  run(r, "jj", "new", left, right, "-m", "merge", "--quiet");
  const c = op("check", proj, "--at", "@", "--json");
  assert.equal(c.status, 1);
  assert.ok(JSON.parse(c.stdout).findings.some((f: any) => f.rule === "operbe/conflict" && f.file === "operations/archive-conversation.md"));

  // 3b. Several commits, none, not a repo: exit 2.
  assert.equal(op("check", proj, "--at", "all()").status, 2);
  assert.match(op("check", proj, "--at", "none()").stderr, /names no commit/);
  assert.match(op("check", tmp, "--at", "@").stderr, /isn't in a jj repo/);
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log("jj: ok");
