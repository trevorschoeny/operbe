// The package as users get it: packed, installed into an empty project, run with npx, imported.
// Catches what a symlink or a source checkout hides (a missing file in "files", a bin that isn't
// executable, an export that points nowhere). Run: node test/pack.ts (after build).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "operbe-pack-"));
try {
  const tgz = execFileSync("npm", ["pack", "--silent", "--pack-destination", dir], { cwd: repo, encoding: "utf8" }).trim().split("\n").at(-1)!;
  writeFileSync(join(dir, "package.json"), '{"name":"consumer","private":true,"type":"module"}');
  execFileSync("npm", ["install", "--silent", "--no-audit", "--no-fund", join(dir, tgz)], { cwd: dir });
  const npx = (...args: string[]) => spawnSync("npx", ["--no-install", "operbe", ...args], { cwd: dir, encoding: "utf8" });
  const npxIn = (input: string, ...args: string[]) => spawnSync("npx", ["--no-install", "operbe", ...args], { cwd: dir, encoding: "utf8", input });
  const example = join(dir, "node_modules/operbe/skills/operbe/example");     // the skill ships inside

  const ok = npx("check", example);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /^0 errors · \d+ gaps · behaviors \d+\/\d+ firm · actions \d+\/\d+ firm$/m);
  const json = JSON.parse(npx("check", example, "--json").stdout);
  assert.equal(json.counts.errors, 0);
  // A root with no operbe.md, or no such folder, is a mistake in the command: exit 2, never a digest (review 6).
  for (const c of ["check", "describe", "index"]) assert.equal(npx(c, dir).status, 2, c);
  const missing = npx("describe", join(dir, "does-not-exist"));
  assert.equal(missing.status, 2); assert.equal(missing.stdout, ""); assert.match(missing.stderr, /no such folder/);
  assert.equal(npx("diff", dir, example).status, 2);
  assert.equal(npx("nonsense").status, 2);

  // reconcile: names on stdin, one per line or a JSON array (M1: JSON in, JSON out).
  const ops = ["archive-conversation", "unarchive-conversation", "set-conversation-title", "list-conversations"];
  assert.equal(npxIn(ops.join("\n"), "reconcile", example, "--kind", "operation", "--names", "-").status, 0);
  const r = npxIn(JSON.stringify([...ops.slice(1), "delete-everything"]), "reconcile", example, "--kind", "operation", "--names", "-", "--json");
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(r.stdout).findings.map((f: any) => f.rule).sort(), ["operbe/reconcile-unbuilt", "operbe/reconcile-unlisted"]);
  assert.equal(npx("reconcile", example, "--kind", "action", "--names", "-").status, 2);   // no --front-end

  // Big output over a pipe arrives whole (it once stopped at 64 KB).
  const big = join(dir, "big");
  mkdirSync(join(big, "operations"), { recursive: true });
  writeFileSync(join(big, "operbe.md"), "---\noperbe: 1\noperations: operations\nbehaviors: operations\nfront-ends: []\n---\n## Decisions\n## Known deviations\n");
  for (let i = 0; i < 300; i++) writeFileSync(join(big, "operations", `op-${i}.md`), `---\nname: op-${i}\nclass: odd\n---\n## Sentence\n`);
  const out = npx("check", big, "--json");
  assert.ok(out.stdout.length > 65536, `only ${out.stdout.length} bytes`);
  assert.equal(JSON.parse(out.stdout).counts.errors, JSON.parse(out.stdout).findings.length);
  assert.equal(out.status, 1);
  const bigDescription = npx("describe", big);
  assert.equal(bigDescription.status, 0);
  assert.ok(bigDescription.stdout.length > 65536, `describe printed only ${bigDescription.stdout.length} bytes`);
  assert.equal(JSON.parse(bigDescription.stdout).format, "operbe.description/1");

  // describe --body prints exactly the conformance bytes, and their SHA-256 is the digest.
  const conf = join(dir, "node_modules/operbe/conformance/describe/example");
  const bodyOut = spawnSync("npx", ["--no-install", "operbe", "describe", join(conf, "project"), "--body"], { cwd: dir });
  assert.ok(bodyOut.stdout.equals(readFileSync(join(conf, "body.json"))), "describe --body bytes");
  assert.equal(`sha256:${createHash("sha256").update(bodyOut.stdout).digest("hex")}`, readFileSync(join(conf, "digest"), "utf8").trim());
  // diff: --fail-on sets the exit code; JSON names both digests.
  const diffCase = join(dir, "node_modules/operbe/conformance/diff/core");
  assert.equal(npx("diff", join(diffCase, "a"), join(diffCase, "b")).status, 0);
  assert.equal(npx("diff", join(diffCase, "a"), join(diffCase, "b"), "--fail-on", "breaking").status, 1);
  assert.equal(npx("diff", join(diffCase, "a"), join(diffCase, "a"), "--fail-on", "warning").status, 0);
  const dj = JSON.parse(npx("diff", join(diffCase, "a"), join(diffCase, "b"), "--json").stdout);
  assert.match(dj.from, /^sha256:/); assert.ok(dj.changes.length > 0);
  writeFileSync(join(dir, "a.json"), npx("describe", join(diffCase, "a")).stdout);
  assert.equal(npx("diff", join(dir, "a.json"), join(diffCase, "b"), "--fail-on", "breaking").status, 1);   // a description file as a side
  assert.equal(npx("diff", join(dir, "package.json"), join(diffCase, "b")).status, 2);                         // not a description
  // A description file is trusted only as far as it checks out (review 5): a body edited after
  // describing, another format, or no findings list all exit 2 with the reason.
  const desc = JSON.parse(readFileSync(join(dir, "a.json"), "utf8"));
  const bad = (name: string, d: unknown, why: RegExp) => {
    writeFileSync(join(dir, name), JSON.stringify(d));
    const r = npx("diff", join(dir, name), join(diffCase, "b"));
    assert.equal(r.status, 2, name); assert.match(r.stderr, why, name);
  };
  bad("tampered.json", { ...desc, body: { ...desc.body, profile: { ...desc.body.profile, operbe: "2" } } }, /body hashes to/);
  bad("format.json", { ...desc, format: "operbe.description/9" }, /this build reads/);
  bad("nofindings.json", { ...desc, findings: undefined }, /no findings/);

  assert.equal(npx("schema").stdout, readFileSync(join(dir, "node_modules/operbe/schema/description.schema.json"), "utf8"));

  writeFileSync(join(dir, "use.js"), `import { read, check, folderSource } from "operbe";
    console.log(check(read(folderSource(${JSON.stringify(example)}))).length);
    const jj = await import("operbe/jj"); if (typeof jj.jjSource !== "function") throw new Error("operbe/jj");`);
  assert.match(execFileSync("node", ["use.js"], { cwd: dir, encoding: "utf8" }), /^\d+\n$/);
  console.log(`pack: ok (${tgz})`);
} finally { rmSync(dir, { recursive: true, force: true }); }
