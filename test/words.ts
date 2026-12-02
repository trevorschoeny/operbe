// The method's words: behaviors describe front ends and actions call operations; nothing is a chain.
// Fails on chain phrasing or rc.2's old name in the method's text: the skill, the README, the
// schema, and the code (its messages and comments). History (CHANGELOG, REVIEW.md) and tests are
// left out. Run: node test/words.ts
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const PHRASES = /ends in|carries out|carry out|straight to operations|for UIs only|UIs only|client action/i;
// "file:line text" entries that may stay, each with its reason. Keep it empty if you can.
const ALLOWED = new Set<string>([]);

const files = (p: string): string[] => statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : [p];
const bad: string[] = [];
for (const root of ["skills", "README.md", "schema", "src"]) for (const f of files(join(repo, root))) {
  if (!/\.(md|ts|json)$/.test(f)) continue;
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    const at = `${f.slice(repo.length + 1)}:${i + 1}`;
    if (PHRASES.test(l) && !ALLOWED.has(at)) bad.push(`${at}: ${l.trim()}`);
  });
}
if (bad.length) { console.log(`words: ${bad.length} lines with chain phrasing or an old name:\n${bad.join("\n")}`); process.exit(1); }
console.log("words: ok");
