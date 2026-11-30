// migrations/chugg/rename.ts on a tiny Spec: idempotent, never edits an unclosed header or a file
// with a byte-order mark, and never overwrites an edited chugg/architecture.md. Run: node test/rename.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "../migrations/chugg/rename.ts");
const dir = mkdtempSync(join(tmpdir(), "operbe-rename-"));
try {
  for (const d of ["operations", "behaviors", "client-actions", "chugg"]) mkdirSync(join(dir, d));
  const put = (p: string, t: string) => writeFileSync(join(dir, p), t);
  put("operbe.md", "---\noperbe: 0.2\noperations: operations\nbehaviors: behaviors\nuis: [mac]\n---\n## Decisions\n## Known deviations\n");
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
  assert.match(readFileSync(join(dir, "operbe.md"), "utf8"), /^operbe: 1\nopera[\s\S]*^architectures: \[chugg\]$/m);
  // Chugg edits its declaration; a second run changes nothing, that edit included.
  const decl = readFileSync(join(dir, "chugg/architecture.md"), "utf8") + "\n<!-- edited by Chugg -->\n";
  put("chugg/architecture.md", decl);
  const before = ["operbe.md", "operations/send-message.md"].map((p) => readFileSync(join(dir, p), "utf8"));
  assert.match(run(), /kept chugg\/architecture\.md/);
  assert.equal(readFileSync(join(dir, "chugg/architecture.md"), "utf8"), decl);
  assert.deepEqual(["operbe.md", "operations/send-message.md"].map((p) => readFileSync(join(dir, p), "utf8")), before);
  console.log("rename: ok");
} finally { rmSync(dir, { recursive: true, force: true }); }
