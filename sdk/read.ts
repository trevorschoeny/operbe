// operbe SDK, part 1: Read. A project's files in, one plain model out.
//
// It reads exactly the formats in skills/operbe/references/formats.md and adds nothing to them.
// Nothing here judges a record: a record that is wrong is still read as it is written, and Check
// (check.ts) says what is wrong with it. The only thing Read reports is a file it couldn't read
// at all (no header), because then there is nothing to hand on.
//
// Every header field is kept as written in `head`, including fields operbe doesn't know. That is
// how an architecture adds its own fields (`mycelium.cell: rooms`) without operbe knowing them.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve, basename } from "node:path";

export type Value = string | string[];
export type Head = Record<string, Value>;

// One record file, as written.
export interface Record_ {
  file: string;                       // where it is, as Check names it: "operations/x.md"
  path: string;                       // the full path on disk
  stem: string;                       // the file name without .md
  head: Head;                         // every header field, comments removed
  sections: Record<string, string>;   // section title -> its text, trimmed
  titles: string[];                   // the section titles in the order written
  readable: boolean;                  // false: no header between --- lines
}

export interface Operation extends Record_ {
  name: string;
  class: string;                      // query | change | signal (as written; Check says if not)
  stub: boolean;                      // header only: the facts live in the project's interface language
  facts: {                            // what a host may use at runtime (see bind.ts)
    needs: string; safeToRepeat: boolean; takenBackBy: string; risk: string; manyAtOnce: string;
    sentence: string; holdsOnlyIf: string;
  };
}
export interface Behavior extends Record_ { id: string; name: string; status: string; form: number; uis: string[]; operations: string[] }
export interface ClientAction extends Record_ { name: string; class: string; status: string; form: number; uis: string[]; behaviors: string[]; operations: string[] }
// One line of a coverage file: a behavior or client action, on one UI.
export interface CoverageLine { ui: string; file: string; cells: string[] }

export interface Project {
  root: string;
  profile: Record_;
  uis: string[];
  folders: { operations: string; behaviors: string; clientActions: string | null };  // full paths; clientActions null: the project keeps none
  operations: Operation[];
  behaviors: Behavior[];
  clientActions: ClientAction[];
  coverage: Record<string, CoverageLine[] | null>;   // ui -> its lines; null: no coverage file for it yet
}

// A header line `key: value`; text after " #" is a comment; [a, b] is a list.
export function parseRecord(text: string, file: string, path = file): Record_ {
  const stem = basename(path).replace(/\.md$/, "");
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { file, path, stem, head: {}, sections: {}, titles: [], readable: false };
  const head: Head = {};
  for (let line of m[1].split(/\r?\n/)) {
    line = line.split(" #")[0].trimEnd();
    const at = line.indexOf(":");
    if (at < 0) continue;
    let v: Value = stripQuotes(line.slice(at + 1).trim());
    if (v.startsWith("[") && v.endsWith("]")) v = v.slice(1, -1).split(",").map((x) => x.trim()).filter(Boolean);
    head[line.slice(0, at).trim()] = v;
  }
  // Sections start with "## ". Text before the first one belongs to none.
  const parts = m[2].split(/^## +(.+)$/m);
  const titles = parts.filter((_, i) => i % 2 === 1).map((t) => t.trim());
  const sections: Record<string, string> = {};
  titles.forEach((t, i) => { sections[t] = parts[2 * i + 2].trim(); });
  return { file, path, stem, head, sections, titles, readable: true };
}

// Lines as Python's splitlines gives them: a final newline ends the last line, it doesn't start another.
const splitLines = (t: string) => { const l = t.split(/\r\n|\n|\r/); if (l.at(-1) === "") l.pop(); return l; };
const stripQuotes = (s: string) => s.replace(/^"+|"+$/g, "");
const str = (v: Value | undefined) => (typeof v === "string" ? v : "");
const list = (v: Value | undefined) => (Array.isArray(v) ? v : []);
const formOf = (v: Value | undefined) => (typeof v === "string" && /^[0-9]+$/.test(v) ? Number(v) : 0);
const mdFiles = (dir: string, prefix = "") => (isDir(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md") && f.startsWith(prefix)).sort() : []);
export const isDir = (p: string) => existsSync(p) && statSync(p).isDirectory();
const load = (dir: string, label: string, f: string) => parseRecord(readFileSync(join(dir, f), "utf8"), `${label}/${f}`, join(dir, f));
const uisOf = (applies: Value | undefined, all: string[]) => (applies === "all" ? all : list(applies));

export function readProject(root: string): Project {
  root = resolve(root);
  const profilePath = join(root, "operbe.md");
  if (!existsSync(profilePath)) throw new Error(`${root}/operbe.md not found. See references/adopting.md.`);
  const profile = parseRecord(readFileSync(profilePath, "utf8"), "operbe.md", profilePath);
  const uis = list(profile.head.uis);
  const folder = (key: string) => join(root, str(profile.head[key]) || key);
  const opsDir = folder("operations"), behDir = folder("behaviors");
  const actDir = "client-actions" in profile.head ? (str(profile.head["client-actions"]) ? join(root, str(profile.head["client-actions"])) : "") : null;

  const operations: Operation[] = mdFiles(opsDir).map((f) => {
    const r = load(opsDir, "operations", f), h = r.head;
    return {
      ...r, name: str(h.name), class: str(h.class),
      stub: Object.keys(h).length <= 2 && !Object.keys(r.sections).length,
      facts: {
        needs: str(h.needs), safeToRepeat: h["safe-to-repeat"] === "yes", takenBackBy: str(h["taken-back-by"]),
        risk: str(h.risk), manyAtOnce: str(h["many-at-once"]), sentence: r.sections["Sentence"] ?? "", holdsOnlyIf: r.sections["Holds only if"] ?? "",
      },
    };
  });
  const behaviors: Behavior[] = mdFiles(behDir, "B-").map((f) => {
    const r = load(behDir, "behaviors", f), h = r.head;
    return { ...r, id: str(h.id), name: str(h.name), status: str(h.status), form: formOf(h.form), uis: uisOf(h["applies-to"], uis), operations: list(h.operations) };
  });
  const clientActions: ClientAction[] = actDir ? mdFiles(actDir).filter((f) => f !== "INDEX.md" && f !== "README.md").map((f) => {
    const r = load(actDir, "client-actions", f), h = r.head;
    return { ...r, name: str(h.name), class: str(h.class), status: str(h.status), form: formOf(h.form), uis: uisOf(h["applies-to"], uis), behaviors: list(h.behaviors), operations: list(h.operations) };
  }) : [];

  // Coverage: one file per UI; every line kept, split into cells. Check decides which lines count.
  const coverage: Record<string, CoverageLine[] | null> = {};
  for (const ui of uis) {
    const p = join(behDir, "coverage", `${ui}.md`);
    coverage[ui] = existsSync(p) ? splitLines(readFileSync(p, "utf8")).map((line) => ({
      ui, file: `behaviors/coverage/${ui}.md`, cells: line.trim().replace(/^\|+|\|+$/g, "").split("|").map((c) => c.trim()),
    })) : null;
  }
  return { root, profile, uis, folders: { operations: opsDir, behaviors: behDir, clientActions: actDir }, operations, behaviors, clientActions, coverage };
}
