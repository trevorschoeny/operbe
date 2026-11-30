// An in-memory Source for tests: project-relative path -> text.
import type { Source } from "../dist/index.js";
export const mem = (files: Record<string, string>): Source => ({
  read: (p) => files[p] ?? null,
  list: (d) => {
    const names = Object.keys(files).filter((p) => p.startsWith(d + "/") && !p.slice(d.length + 1).includes("/")).map((p) => p.slice(d.length + 1)).sort();
    return names.length ? names : null;
  },
});
