// Where a project's files come from. The core reads only through this, so it never touches the
// disk itself: a working folder (folderSource, below), a jj commit (operbe/jj), or a test's
// in-memory files all look the same to it.
//
// Paths are project-relative POSIX ("operations/archive-conversation.md"); "" is the root.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface Source {
  // The names of the files directly in `dir` (not folders), sorted. null: there is no such folder.
  list(dir: string): string[] | null;
  // The file's text, or null if there is no such file.
  read(path: string): string | null;
}

// The working folder at `root`.
export function folderSource(root: string): Source {
  const abs = (p: string) => join(root, ...p.split("/"));
  return {
    list(dir) {
      try { return readdirSync(abs(dir), { withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => e.name).sort(); }
      catch { return null; }
    },
    read(path) {
      try { return readFileSync(abs(path), "utf8"); } catch { return null; }
    },
  };
}
