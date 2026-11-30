// A finding: one thing check (or read) has to say about a project. Errors fail the check; gaps are
// information and never fail it. `rule` ids are namespaced (`operbe/...`, `chugg/...`) and are API:
// hosts and CI may match on them, so an id is never reused for a different rule.
export interface Finding {
  rule: string;
  level: "error" | "gap";
  file: string;          // project-relative POSIX path
  line?: number;         // 1-based; absent when the problem is something missing
  record?: string;       // the operation's or client action's name, the behavior's id
  field?: string;        // the header field it is about
  message: string;
}

// Order for printing: by file, then line (a finding with no line first), then as found.
export const sortFindings = (fs: Finding[]): Finding[] =>
  fs.map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.file < b.f.file ? -1 : a.f.file > b.f.file ? 1 : (a.f.line ?? 0) - (b.f.line ?? 0) || a.i - b.i))
    .map(({ f }) => f);

// One line per finding, in the shape editors and CI problem matchers read: `file:line: level rule: message`.
export const formatFinding = (f: Finding): string =>
  `${f.file}${f.line ? `:${f.line}` : ""}: ${f.level} ${f.rule}: ${f.message}`;
