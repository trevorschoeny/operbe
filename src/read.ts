// read: a project's files in, one plain model out. It never throws on a bad record: whatever it
// can't make sense of becomes a finding with a line number, and the record is still read as far
// as it goes, so check can say everything else that is wrong with it.
//
// read judges only the *grammar* (formats.md, "The header grammar"). Whether a value is allowed
// is check's business.
import type { Finding } from "./findings.ts";
import type { Source } from "./source.ts";

export type Value = string | string[];
export interface Field { value: Value; line: number }
export interface Section { title: string; text: string; line: number }
export type Kind = "profile" | "operation" | "behavior" | "client-action";

// One record file, as written.
export interface Rec {
  kind: Kind;
  file: string;                       // project-relative path, e.g. "operations/archive-conversation.md"
  stem: string;                       // the file name without .md
  readable: boolean;                  // false: no header between --- lines; nothing else was read
  fields: Record<string, Field>;      // header fields in written order, comments removed
  sections: Section[];                // "## " sections in written order; text LF-normalized and trimmed
}

// One line of a coverage file. Every line is kept; check decides which ones are rows.
export interface CoverageLine { line: number; cells: string[] }

export interface Model {
  profile: Rec | null;                // null: there is no operbe.md
  uis: string[];
  folders: { operations: string; behaviors: string; clientActions: string | null };  // null: the project keeps no client actions; "": the line is empty
  absent: string[];                   // folders the profile names that don't exist
  operations: Rec[];
  behaviors: Rec[];
  clientActions: Rec[];
  coverage: Record<string, { file: string; lines: CoverageLine[] | null }>;   // per UI; lines null: no file yet
  findings: Finding[];                // what read itself found (the grammar)
}

// --- The header grammar -------------------------------------------------------------------------
// key: value          a key is lowercase words joined by hyphens, optionally prefixed `arch.`
// key: [a, b]         a list; items are split on commas and trimmed, so an item can't hold a comma
// key: value  # note  " #" then a space (or the line's end) starts a comment
// Nothing else: no quotes, no indentation, no multi-line values.
const KEY = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/;
const QUOTED = /^".*"$|^'.*'$/;

export function parseRecord(raw: string, file: string, kind: Kind): { rec: Rec; findings: Finding[] } {
  const stem = file.slice(file.lastIndexOf("/") + 1).replace(/\.md$/, "");
  const rec: Rec = { kind, file, stem, readable: false, fields: {}, sections: [] };
  const findings: Finding[] = [];
  const say = (rule: string, line: number, message: string, field?: string) =>
    findings.push({ rule, level: "error", file, line, ...(field ? { field } : {}), message });

  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  // Text that isn't NFC looks the same as text that is, but compares different (a name, a digest).
  lines.forEach((l, i) => { if (l !== l.normalize("NFC")) say("operbe/not-nfc", i + 1, "this line isn't Unicode NFC; retype the accented letters"); });

  const end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  if (end < 0) return { rec, findings };                         // check reports operbe/no-header
  rec.readable = true;

  for (let i = 1; i < end; i++) {
    const n = i + 1, line = lines[i];
    if (!line.trim()) continue;
    // The comment. " #x" is a trap: it reads as part of the value but would cut it off here.
    let body = line;
    const hash = line.indexOf(" #");
    if (hash >= 0) {
      const after = line[hash + 2];
      if (after !== undefined && after !== " ") say("operbe/comment-cuts-value", n, `' #' starts a comment, so the value is cut off at '${line.slice(hash + 1)}'; put a space after '#' if it is a comment`);
      body = line.slice(0, hash);
    }
    const colon = body.indexOf(":");
    const key = colon < 0 ? "" : body.slice(0, colon);
    if (!KEY.test(key)) { say("operbe/header-line", n, "a header line is 'key: value', the key in lowercase words joined by hyphens"); continue; }
    if (key in rec.fields) { say("operbe/duplicate-key", n, `'${key}' is already set on line ${rec.fields[key].line}; this line is ignored`, key); continue; }
    const text = body.slice(colon + 1).trim();
    let value: Value = text;
    if (text.startsWith("[")) {
      if (!text.endsWith("]")) say("operbe/list-syntax", n, "a list starts with '[' and ends with ']'", key);
      else {
        const inner = text.slice(1, -1).trim();
        value = inner ? inner.split(",").map((x) => x.trim()) : [];
        if (value.some((x) => !x)) say("operbe/list-syntax", n, "a list has an empty item", key);
        if (value.some((x) => /^"|"$/.test(x))) say("operbe/quoted-value", n, "quotes aren't part of the header grammar, and a list item can't hold a comma; write the items bare", key);
      }
    } else if (QUOTED.test(text)) say("operbe/quoted-value", n, "quotes aren't part of the header grammar and would be kept as written; write the value bare", key);
    rec.fields[key] = { value, line: n };
  }

  // Sections: each starts at a "## " line and runs to the next one. Text before the first belongs to none.
  let cur: { title: string; line: number; body: string[] } | null = null;
  const close = () => { if (cur) rec.sections.push({ title: cur.title, line: cur.line, text: cur.body.join("\n").trim() }); };
  for (let i = end + 1; i < lines.length; i++) {
    const m = lines[i].match(/^## +(.+)$/);
    if (!m) { cur?.body.push(lines[i]); continue; }
    close();
    const title = m[1].trim();
    if (rec.sections.some((s) => s.title === title)) say("operbe/duplicate-section", i + 1, `section '${title}' is already written above; only the first is read`);
    cur = { title, line: i + 1, body: [] };
  }
  close();
  rec.sections = rec.sections.filter((s, i, all) => all.findIndex((t) => t.title === s.title) === i);
  return { rec, findings };
}

// --- Field access, shared with check --------------------------------------------------------------
export const str = (r: Rec | null, k: string): string => { const v = r?.fields[k]?.value; return typeof v === "string" ? v : ""; };
export const list = (r: Rec | null, k: string): string[] => { const v = r?.fields[k]?.value; return Array.isArray(v) ? v : []; };
export const section = (r: Rec, title: string): string => r.sections.find((s) => s.title === title)?.text ?? "";

// Project-relative folder from a profile value: "./ops/" -> "ops". ".." stays as written.
const folder = (v: string) => v.split("/").filter((p) => p && p !== ".").join("/");

// --- The project ---------------------------------------------------------------------------------
export function read(src: Source): Model {
  const findings: Finding[] = [];
  const empty: Model = { profile: null, uis: [], folders: { operations: "operations", behaviors: "behaviors", clientActions: null }, absent: [], operations: [], behaviors: [], clientActions: [], coverage: {}, findings };
  const raw = src.read("operbe.md");
  if (raw === null) {
    findings.push({ rule: "operbe/no-profile", level: "error", file: "operbe.md", message: "operbe.md not found; see references/adopting.md" });
    return empty;
  }
  const load = (file: string, kind: Kind): Rec | null => {
    const text = src.read(file);
    if (text === null) return null;
    const { rec, findings: f } = parseRecord(text, file, kind);
    findings.push(...f);
    return rec;
  };
  const profile = load("operbe.md", "profile")!;
  const uis = list(profile, "uis");
  const ops = folder(str(profile, "operations")) || "operations";
  const behs = folder(str(profile, "behaviors")) || "behaviors";
  const acts = "client-actions" in profile.fields ? folder(str(profile, "client-actions")) : null;

  // Every .md file in a folder, except the generated files of operbe ≤ 0.2 and a README.
  const records = (dir: string, kind: Kind, keep: (f: string) => boolean = () => true) =>
    (src.list(dir) ?? []).filter((f) => f.endsWith(".md") && keep(f)).map((f) => load(`${dir}/${f}`, kind)).filter((r) => r !== null);

  const coverage: Model["coverage"] = {};
  for (const ui of uis) {
    const file = `${behs}/coverage/${ui}.md`, text = src.read(file);
    const lines = text === null ? null : text.replace(/\r\n?/g, "\n").split("\n");
    if (lines?.at(-1) === "") lines.pop();
    coverage[ui] = { file, lines: lines?.map((l, i) => ({ line: i + 1, cells: l.trim().replace(/^\|+|\|+$/g, "").split("|").map((c) => c.trim()) })) ?? null };
  }

  return {
    profile, uis, findings, coverage,
    folders: { operations: ops, behaviors: behs, clientActions: acts },
    absent: [ops, behs, ...(acts ? [acts] : [])].filter((d) => src.list(d) === null),
    operations: records(ops, "operation"),
    behaviors: records(behs, "behavior", (f) => f.startsWith("B-")),
    clientActions: acts ? records(acts, "client-action", (f) => f !== "INDEX.md" && f !== "README.md") : [],
  };
}
