// migrations/chugg/rename.ts on a tiny Spec: both steps (0.2 -> rc.2 -> rc.3), idempotent, never edits
// an unclosed header or a file with a byte-order mark, never overwrites an edited chugg/architecture.md,
// and leaves nothing check calls renamed. Run: node test/rename.ts (after build)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check, folderSource, read } from "../dist/index.js";

const script = join(dirname(fileURLToPath(import.meta.url)), "../migrations/chugg/rename.ts");
const dir = mkdtempSync(join(tmpdir(), "operbe-rename-"));
try {
  for (const d of ["operations", "behaviors", "client-actions", "chugg"]) mkdirSync(join(dir, d));   // client-actions/: 0.2's folder
  const put = (p: string, t: string) => writeFileSync(join(dir, p), t);
  put("operbe.md", "---\noperbe: 0.2\noperations: operations\nbehaviors: behaviors\nclient-actions: client-actions\nuis: [phone, desktop, web]\n---\n## Decisions\n## Known deviations\n");
  put("behaviors/B-1.md", "---\nid: B-1\nkind: view\nclient-actions: none          # nothing to call\n---\n");
  put("client-actions/open-thing.md", '---\nname: open-thing\nbehaviors: ["B-1"]\n---\n');
  put("operations/send-message.md", '---\nname: send-message\nclass: change\nrooms: "a"\n---\n## Sentence\nS.\n');
  const unclosed = "---\nname: open-door\nclass: change\n\nrooms: this is prose, not a header\n";
  put("operations/open-door.md", unclosed);
  const bom = "﻿---\nname: close-door\nrooms: x\n---\n";
  put("operations/close-door.md", bom);
  const run = () => execFileSync("node", ["--disable-warning=ExperimentalWarning", script, dir], { encoding: "utf8" });
  const first = run();
  assert.match(first, /skipped: header not closed by ---/); assert.match(first, /skipped: starts with a byte-order mark/);
  assert.match(readFileSync(join(dir, "operations/send-message.md"), "utf8"), /^chugg\.rooms: a$/m);
  assert.equal(readFileSync(join(dir, "operations/open-door.md"), "utf8"), unclosed);
  assert.equal(readFileSync(join(dir, "operations/close-door.md"), "utf8"), bom);
  assert.equal(readFileSync(join(dir, "operbe.md"), "utf8").split("---")[1],
    "\noperbe: 1\noperations: operations\nbehaviors: behaviors\nactions: actions\nfront-ends: [phone, desktop, web]\ngroups:\n  screens: [phone, desktop, web]\narchitectures: [chugg]\n");
  assert.ok(!existsSync(join(dir, "client-actions")) && existsSync(join(dir, "actions/open-thing.md")));
  assert.match(readFileSync(join(dir, "actions/open-thing.md"), "utf8"), /^behaviors: \[B-1\]$/m);
  assert.match(readFileSync(join(dir, "behaviors/B-1.md"), "utf8"), /^actions: {8}none          # nothing to call$/m);
  assert.deepEqual(check(read(folderSource(dir))).filter((f) => f.rule === "operbe/renamed"), []);
  // Chugg edits its declaration; a second run changes nothing, that edit included.
  const decl = readFileSync(join(dir, "chugg/architecture.md"), "utf8") + "\n<!-- edited by Chugg -->\n";
  put("chugg/architecture.md", decl);
  const all = () => ["operbe.md", "operations/send-message.md", "behaviors/B-1.md", ...readdirSync(join(dir, "actions")).map((f) => `actions/${f}`)].map((p) => readFileSync(join(dir, p), "utf8"));
  const before = all();
  assert.match(run(), /kept chugg\/architecture\.md/);
  assert.equal(readFileSync(join(dir, "chugg/architecture.md"), "utf8"), decl);
  assert.deepEqual(all(), before);
  console.log("rename: ok");
} finally { rmSync(dir, { recursive: true, force: true }); }
