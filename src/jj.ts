// operbe/jj: a Source at a jj revision. A separate subpath: the core never imports this file, so
// using operbe never needs jj (test/jj.ts proves it). Only the CLI's --at loads it.
//
//   jjSource(root, rev) -> { source, commit, change, findings }
//
// - Every jj call passes --ignore-working-copy: reading must not snapshot the working copy, which
//   would write a jj operation as a side effect.
// - `rev` must resolve to exactly one commit. None, several, or a divergent change is refused.
// - All the project's .md files come from one `jj file show` call: a template writes a header with
//   a random marker before each file, and the output is split on it.
// - A file with a conflict at that revision is a finding (operbe/conflict), with its text as jj
//   prints it (conflict markers and all).
// - The ids are returned beside the source for a runner to put next to the description. They never
//   go into the description's body: the same files give the same digest whatever commit holds them.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { relative, sep } from "node:path";
import type { Finding } from "./findings.ts";
import type { Source } from "./source.ts";

// Something about jj or the revision, not about the project: the CLI exits 2 on it.
export class JjError extends Error {}

export interface JjAt { source: Source; rev: string; commit: string; change: string; findings: Finding[] }

function jj(cwd: string, args: string[]): string {
  const r = spawnSync("jj", ["--ignore-working-copy", "--color=never", ...args], { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
  if ((r.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT")
    throw new JjError("--at reads a revision with jj, and jj isn't installed or isn't on PATH (https://jj-vcs.dev)");
  if (r.error) throw new JjError(`jj: ${r.error.message}`);
  if (r.status !== 0) throw new JjError(`jj: ${r.stderr.trim().replace(/^Error: /, "")}`);
  return r.stdout;
}
// A string literal inside a jj template or fileset.
const lit = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export function jjSource(root: string, rev: string): JjAt {
  // The repo may hold the project in a subfolder: jj paths are repo-relative, a Source's are project-relative.
  let repo: string;
  try { repo = jj(realpathSync(root), ["root"]).trim(); }
  catch (e) { if (e instanceof JjError && /no jj repo/i.test(e.message)) throw new JjError(`${root} isn't in a jj repo (for a git repo: jj git init --colocate)`); throw e; }
  const prefix = relative(realpathSync(repo), realpathSync(root)).split(sep).join("/");

  const lines = jj(repo, ["log", "-r", rev, "--no-graph", "-T", 'commit_id ++ " " ++ change_id ++ "\\n"']).split("\n").filter(Boolean);
  if (!lines.length) throw new JjError(`'${rev}' names no commit`);
  if (lines.length > 1) throw new JjError(`'${rev}' names ${lines.length} commits; --at needs exactly one`);
  const [commit, change] = lines[0].split(" ");

  const mark = `@@operbe-${randomBytes(12).toString("hex")}@@`;
  const fileset = `root-glob:"**/*.md"${prefix ? ` & root:${lit(prefix)}` : ""}`;
  let out = "";
  try { out = jj(repo, ["file", "show", "-r", commit, "-T", `${lit(mark)} ++ path ++ ${lit(mark)} ++ conflict ++ "\\n"`, fileset]); }
  catch (e) { if (!(e instanceof JjError && /no such path|matched no files|doesn't exist/i.test(e.message))) throw e; }   // nothing there: an empty project

  // out = mark path mark conflict \n content mark path mark conflict \n content ...
  const files = new Map<string, string>(), findings: Finding[] = [];
  const parts = out.split(mark);
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const path = prefix ? parts[i].slice(prefix.length + 1) : parts[i];
    const rest = parts[i + 1], nl = rest.indexOf("\n");
    files.set(path, rest.slice(nl + 1));
    if (rest.slice(0, nl) === "true")
      findings.push({ rule: "operbe/conflict", level: "error", file: path, message: `this file has a jj conflict at ${rev}; resolve it, and describe again` });
  }
  const source: Source = {
    read: (p) => files.get(p) ?? null,
    list: (dir) => {
      const pre = dir ? `${dir}/` : "";
      const under = [...files.keys()].filter((p) => p.startsWith(pre));
      // A folder exists at a revision if any file is under it (jj, like git, keeps no empty folders).
      return under.length ? under.map((p) => p.slice(pre.length)).filter((n) => !n.includes("/")).sort() : null;
    },
  };
  return { source, rev, commit, change, findings };
}
