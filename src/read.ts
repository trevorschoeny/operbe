// read: a project's files in, one plain model out. It never throws on a bad record: whatever it
// can't make sense of becomes a finding with a line number, and the record is still read as far
// as it goes, so check can say everything else that is wrong with it.
//
// read judges only the *grammar* (formats.md, "The header grammar"). Whether a value is allowed
// is check's business.
import type { Finding } from "./findings.ts";
import type { Source } from "./source.ts";

// A header value: text, a list, or (only the profile's `groups`) a map of lists.
export type Value = string | string[] | Record<string, string[]>;
export interface Field { value: Value; line: number }
export interface Section { title: string; text: string; line: number }
export type Kind = "profile" | "operation" | "behavior" | "action" | "architecture";
export const RECORD_KINDS = ["operation", "behavior", "action"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

// One record file, as written.
export interface Rec {
  kind: Kind;
  file: string;                       // project-relative path, e.g. "operations/archive-conversation.md"
  stem: string;                       // the file name without .md
  readable: boolean;                  // false: no header between --- lines; nothing else was read
  fields: Record<string, Field>;      // header fields in written order, comments removed. No prototype: a key is only ever a field
  sections: Section[];                // "## " sections in written order; text LF-normalized and trimmed
}

// One line of a coverage file. Every line is kept; check decides which ones are rows.
export interface CoverageLine { line: number; cells: string[] }

export interface Model {
  profile: Rec | null;                // null: there is no operbe.md
  frontEnds: string[];                // everything that acts for a person, as the profile names them
  groups: Record<string, string[]>;   // the profile's named groups of front ends, as written
  folders: { operations: string; behaviors: string; actions: string | null };  // null: the project keeps no actions; "": the line is empty
  absent: string[];                   // folders the profile names that don't exist
  operations: Rec[];
  behaviors: Rec[];
  actions: Rec[];
  coverage: Record<string, { file: string; lines: CoverageLine[] | null }>;   // per front end; lines null: no file yet
  architectures: Architecture[];      // the declarations found; an architecture with no file has none
  findings: Finding[];                // what read itself found (the grammar)
}

// --- Architecture declarations (formats.md, "Architecture declarations") --------------------------
// `<arch>/architecture.md`: a record file whose `## Fields` and `## Diff rules` sections each hold
// one table. A row that can't be read is a finding and is left out; the rest still apply.
export type Required = "yes" | "no" | { when: string; is: string[] };   // when <field> is <value | [a, b]>
export interface DeclaredField { field: string; on: RecordKind; required: Required; values: string[] | null; line: number }
export interface DiffRule { field: string; change: "added" | "removed" | "changed"; level: "breaking" | "warning" | "info"; line: number }
export interface Architecture { name: string; file: string; fields: DeclaredField[]; diffRules: DiffRule[] }

// --- The header grammar -------------------------------------------------------------------------
// key: value          a key is lowercase words joined by hyphens, optionally prefixed `arch.`
// key: [a, b]         a list; items are split on commas and trimmed, so an item can't hold a comma
// key: value  # note  " #" then a space (or the line's end) starts a comment
// Nothing else: no quotes, no multi-line values, and no indentation, except in the profile's
// `groups`: the line `groups:` and then one indented `name: [a, b]` line per group.
const KEY = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/;
const QUOTED = /^".*"$|^'.*'$/;

// A file's lines: a leading byte-order mark dropped (editors on Windows write one; it isn't
// content), CRLF and CR as LF.
export const linesOf = (raw: string) => raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
// A map keyed by text from a file. With no prototype, a key such as `constructor` is just a key:
// it can't read or overwrite anything of Object's (review finding 1).
export const dict = <T>(): Record<string, T> => Object.create(null);

export function parseRecord(raw: string, file: string, kind: Kind): { rec: Rec; findings: Finding[] } {
  const stem = file.slice(file.lastIndexOf("/") + 1).replace(/\.md$/, "");
  const rec: Rec = { kind, file, stem, readable: false, fields: dict(), sections: [] };
  const findings: Finding[] = [];
  const say = (rule: string, line: number, message: string, field?: string) =>
    findings.push({ rule, level: "error", file, line, ...(field ? { field } : {}), message });

  const lines = linesOf(raw);
  // Text that isn't NFC looks the same as text that is, but compares different (a name, a digest).
  lines.forEach((l, i) => { if (l !== l.normalize("NFC")) say("operbe/not-nfc", i + 1, "this line isn't Unicode NFC; retype the accented letters"); });

  const end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  if (end < 0) return { rec, findings };                         // check reports operbe/no-header
  rec.readable = true;

  let groups: Record<string, string[]> | null = null as Record<string, string[]> | null;           // set while reading the profile's indented groups
  for (let i = 1; i < end; i++) {
    const n = i + 1, raw = lines[i];
    if (!raw.trim()) continue;
    const indented = /^\s/.test(raw);
    if (!indented) groups = null;
    const line: string = indented && groups ? raw.trimStart() : raw;
    // The comment. " #x" is a trap: it reads as part of the value but would cut it off here.
    let body: string = line;
    const hash = line.indexOf(" #");
    if (hash >= 0) {
      const after = line[hash + 2];
      if (after !== undefined && after !== " ") say("operbe/comment-cuts-value", n, `' #' starts a comment, so the value is cut off at '${line.slice(hash + 1)}'; put a space after '#' if it is a comment`);
      body = line.slice(0, hash);
    }
    const colon: number = body.indexOf(":");
    const key: string = colon < 0 ? "" : body.slice(0, colon);
    if (!KEY.test(key)) { say("operbe/header-line", n, "a header line is 'key: value', the key in lowercase words joined by hyphens"); continue; }
    const into: Record<string, unknown> = indented && groups ? groups : rec.fields;
    if (key in into) { say("operbe/duplicate-key", n, `'${key}' is already set above; this line is ignored`, key); continue; }
    const text = body.slice(colon + 1).trim();
    let value: string | string[] = text;
    if (text.startsWith("[")) {
      if (!text.endsWith("]")) say("operbe/list-syntax", n, "a list starts with '[' and ends with ']'", key);
      else {
        const inner = text.slice(1, -1).trim();
        value = inner ? inner.split(",").map((x) => x.trim()) : [];
        if (value.some((x) => !x)) say("operbe/list-syntax", n, "a list has an empty item", key);
        if (value.some((x) => /^"|"$/.test(x))) say("operbe/quoted-value", n, "quotes aren't part of the header grammar, and a list item can't hold a comma; write the items bare", key);
      }
    } else if (QUOTED.test(text)) say("operbe/quoted-value", n, "quotes aren't part of the header grammar and would be kept as written; write the value bare", key);
    if (groups && into === groups) { groups[key] = Array.isArray(value) ? value : [value]; continue; }   // check says a group must be a list
    rec.fields[key] = { value, line: n };
    // The profile's `groups:` with nothing after it opens the map its indented lines fill.
    if (kind === "profile" && key === "groups" && value === "") rec.fields[key].value = groups = dict();
  }

  // Sections: each starts at a "## " line and runs to the next one. Text before the first belongs to none.
  // A "## " line inside a fenced code block (``` or ~~~) is text, not a heading.
  let cur: { title: string; line: number; body: string[] } | null = null, fence = "";
  const close = () => { if (cur) rec.sections.push({ title: cur.title, line: cur.line, text: cur.body.join("\n").trim() }); };
  for (let i = end + 1; i < lines.length; i++) {
    const f = lines[i].match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) fence = fence ? "" : f;
    const m = fence ? null : lines[i].match(/^## +(.+)$/);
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
// A value's items: a list as it is, text as one item (none if empty), a map as none.
export const items = (v: Value | undefined): string[] => (Array.isArray(v) ? v : typeof v === "string" && v ? [v] : []);
export const section = (r: Rec, title: string): string => r.sections.find((s) => s.title === title)?.text ?? "";

// Project-relative folder from a profile value: "./ops/" -> "ops". null: it would leave the project
// ("..", or an absolute path), which read refuses: a profile can't make operbe read outside its root.
const folder = (v: string) => (/^[/\\]|^[a-zA-Z]:|(^|[/\\])\.\.([/\\]|$)/.test(v) ? null : v.split("/").filter((p) => p && p !== ".").join("/"));
// A front end or architecture name becomes one path segment, so it is a plain name: no slash, no dot first.
const SEGMENT = /^[^/\\.][^/\\]*$/;

// --- The project ---------------------------------------------------------------------------------
export function read(src: Source): Model {
  const findings: Finding[] = [];
  // Every file goes through here. One left mid-merge (git's or jj's conflict markers in the folder)
  // says so, rather than surfacing only as header lines that don't parse.
  const get = (file: string) => {
    const text = src.read(file);
    const i = text === null ? -1 : linesOf(text).findIndex((l) => /^<{7}( |$)/.test(l));
    if (i >= 0) findings.push({ rule: "operbe/conflict", level: "error", file, line: i + 1, message: "this file has conflict markers; resolve the conflict, and check again" });
    return text;
  };
  const empty: Model = { profile: null, frontEnds: [], groups: dict(), folders: { operations: "operations", behaviors: "behaviors", actions: null }, absent: [], operations: [], behaviors: [], actions: [], coverage: {}, architectures: [], findings };
  const raw = get("operbe.md");
  if (raw === null) {
    findings.push({ rule: "operbe/no-profile", level: "error", file: "operbe.md", message: "operbe.md not found; see references/adopting.md" });
    return empty;
  }
  const load = (file: string, kind: Kind): Rec | null => {
    const text = get(file);
    if (text === null) return null;
    const { rec, findings: f } = parseRecord(text, file, kind);
    findings.push(...f);
    return rec;
  };
  const profile = load("operbe.md", "profile")!;
  const outside = (field: string, what: string) => findings.push({ rule: "operbe/path", level: "error", file: "operbe.md", line: profile.fields[field]?.line, field, message: `${what} would be read from outside the project; name something inside it` });
  const dirOf = (field: string) => { const d = folder(str(profile, field)); if (d === null) outside(field, `'${str(profile, field)}'`); return d; };
  const named = (field: string) => list(profile, field).filter((n) => SEGMENT.test(n) || (outside(field, `'${n}'`), false));
  // A profile still on rc.2's names (`uis`, `client-actions`) is read by them, so check reports the
  // rename once (operbe/renamed) instead of everything that follows from reading nothing.
  const frontEnds = named("front-ends" in profile.fields ? "front-ends" : "uis");
  const g = profile.fields.groups?.value;
  const groups = g && typeof g === "object" && !Array.isArray(g) ? g : dict<string[]>();
  const ops = dirOf("operations") || "operations";
  const behs = dirOf("behaviors") || "behaviors";
  const actsField = "actions" in profile.fields ? "actions" : "client-actions" in profile.fields ? "client-actions" : null;
  const acts = actsField ? dirOf(actsField) ?? "" : null;
  // The folder's name before rc.3, still on disk and not what the profile names: rename it.
  if (acts !== "client-actions" && src.list("client-actions") !== null)
    findings.push({ rule: "operbe/renamed", level: "error", file: "client-actions", message: "the folder 'client-actions' was renamed 'actions' in operbe 1.0.0-rc.3; rename it, and write 'actions: actions' in operbe.md" });

  // Every .md file in a folder, except the generated files of operbe ≤ 0.2 and a README.
  const records = (dir: string, kind: Kind, keep: (f: string) => boolean = () => true) =>
    (src.list(dir) ?? []).filter((f) => f.endsWith(".md") && keep(f)).map((f) => load(`${dir}/${f}`, kind)).filter((r) => r !== null);

  const coverage: Model["coverage"] = dict();
  for (const fe of frontEnds) {
    const file = `${behs}/coverage/${fe}.md`, text = get(file);
    const lines = text === null ? null : linesOf(text);
    if (lines?.at(-1) === "") lines.pop();
    coverage[fe] = { file, lines: lines?.map((l, i) => ({ line: i + 1, cells: cellsOf(l) })) ?? null };
  }

  const architectures = named("architectures").flatMap((name) => {
    const file = `${name}/architecture.md`, text = get(file);
    if (text === null) return [];                                  // no declaration: operbe stays hands-off
    const { arch, findings: f } = parseArchitecture(text, file, name);
    findings.push(...f);
    return [arch];
  });

  return {
    profile, frontEnds, groups, findings, coverage, architectures,
    folders: { operations: ops, behaviors: behs, actions: acts },
    absent: [ops, behs, ...(acts ? [acts] : [])].filter((d) => src.list(d) === null),
    operations: records(ops, "operation"),
    behaviors: records(behs, "behavior", (f) => f.startsWith("B-")),
    actions: acts ? records(acts, "action", (f) => f !== "INDEX.md" && f !== "README.md") : [],
  };
}

// A table row's cells, trimmed. `\|` is a pipe inside a cell, as in GitHub's tables.
const cellsOf = (l: string) => l.trim().replace(/^\|+|(?<!\\)\|+$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
// "[a, b]" -> ["a", "b"]; anything else -> null.
const cellList = (c: string) => (/^\[.*\]$/.test(c) ? c.slice(1, -1).split(",").map((x) => x.trim()).filter(Boolean) : null);

export function parseArchitecture(raw: string, file: string, name: string): { arch: Architecture; findings: Finding[] } {
  const { rec, findings } = parseRecord(raw, file, "architecture");
  const arch: Architecture = { name, file, fields: [], diffRules: [] };
  const bad = (line: number, message: string) => findings.push({ rule: "operbe/declaration", level: "error", file, line, message });
  if (!rec.readable) return { arch, findings };
  if (str(rec, "architecture") !== name) bad(rec.fields.architecture?.line ?? 1, `architecture must be '${name}', the folder it is in`);
  if (str(rec, "format") !== "1") bad(rec.fields.format?.line ?? 1, "format must be 1, the declaration format this build reads");

  // The tables, by section, with each row's line. The first row names the columns; a |---| row is skipped.
  const tables = dict<{ line: number; row: Record<string, string> }[]>();
  let title = "", cols: string[] | null = null;
  linesOf(raw).forEach((l, i) => {
    const h = l.match(/^## +(.+)$/);
    if (h) { title = h[1].trim(); cols = null; return; }
    if (!l.trim().startsWith("|")) return;
    const cells = cellsOf(l);
    if (!cols) { cols = cells; return; }
    if (cells.every((c) => /^:?-+:?$/.test(c))) return;
    const row = dict<string>();
    cols.forEach((c, k) => { row[c] = cells[k] ?? ""; });
    (tables[title] ??= []).push({ line: i + 1, row });
  });

  for (const { line, row } of tables["Fields"] ?? []) {
    const { field, on, required, values } = row;
    if (!field?.startsWith(`${name}.`)) { bad(line, `field '${field ?? ""}' must start with '${name}.'`); continue; }
    if (!(RECORD_KINDS as readonly string[]).includes(on)) { bad(line, `on must be one of ${RECORD_KINDS.join(", ")}`); continue; }
    let req: Required;
    const when = required?.match(/^when (\S+) is (.+)$/);
    if (required === "yes" || required === "no") req = required;
    else if (when) req = { when: when[1], is: cellList(when[2]) ?? [when[2]] };
    else { bad(line, "required must be yes, no, 'when <field> is <value>' or 'when <field> is [a, b]'"); continue; }
    const vs = values ? cellList(values) : null;
    if (values && !vs) { bad(line, "values must be a list: [a, b]"); continue; }
    if (arch.fields.some((f) => f.field === field && f.on === on)) { bad(line, `'${field}' on ${on} is already declared above; this row is ignored`); continue; }
    arch.fields.push({ field, on: on as RecordKind, required: req, values: vs, line });
  }
  for (const { line, row } of tables["Diff rules"] ?? []) {
    const { field, change, level } = row;
    if (!arch.fields.some((f) => f.field === field)) { bad(line, `diff rule for '${field}', which isn't declared under Fields`); continue; }
    if (!["added", "removed", "changed"].includes(change)) { bad(line, "change must be added, removed or changed"); continue; }
    if (!["breaking", "warning", "info"].includes(level)) { bad(line, "level must be breaking, warning or info"); continue; }
    arch.diffRules.push({ field, change: change as DiffRule["change"], level: level as DiffRule["level"], line });
  }
  return { arch, findings };
}
