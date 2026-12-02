// renderIndex: the behavior index, the coverage table and the action index, as markdown.
// operbe ≤ 0.2 committed these as INDEX.md and COVERAGE.md; they changed with every behavior edit
// and made parallel changes conflict, so v1 prints them on demand (`operbe index`) instead.
// Built from the description's body, so it shows exactly what describe would.
import { body } from "./describe.ts";
import type { Model } from "./read.ts";

type Obj = Record<string, any>;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function renderIndex(m: Model): string {
  const b = body(m) as Obj;
  const fes: string[] = b.profile?.["front-ends"] ?? [];
  const groups: Obj = b.profile?.groups ?? {};
  // applies-to: `all`, a group, or a list of front ends and groups.
  const applies = (r: Obj, fe: string) => {
    const a = r["applies-to"];
    if (a === "all") return true;
    const names: string[] = typeof a === "string" ? [a] : Array.isArray(a) ? a : [];
    return names.some((n) => n === fe || (Object.hasOwn(groups, n) && Array.isArray(groups[n]) && groups[n].includes(fe)));
  };
  // A coverage cell: the value, blank if the front end hasn't built it yet, n/a if it doesn't apply.
  const cell = (id: string, r: Obj, fe: string) => b.coverage?.[fe]?.[id]?.value ?? (applies(r, fe) ? "" : "n/a");
  const row = (cells: (string | number)[]) => `| ${cells.join(" | ")} |\n`;
  const head = (cols: string[]) => row(cols) + `|${"---|".repeat(cols.length)}\n`;
  const blank = "Blank = not yet built. n/a = doesn't apply to that front end.\n\n";

  const behaviors = Object.entries<Obj>(b.behaviors ?? {}).sort(([x], [y]) => cmp(x, y));
  let out = "# Behaviors\n\n" + head(["id", "name", "status", "form"]) +
    behaviors.map(([id, r]) => row([id, r.name ?? "", r.status ?? "", r.form ?? ""])).join("");
  out += "\n# Coverage\n\n" + blank + head(["id", "name", ...fes]) +
    behaviors.map(([id, r]) => row([id, r.name ?? "", ...fes.map((u) => cell(id, r, u))])).join("");
  if (b.actions) {
    const acts = Object.entries<Obj>(b.actions).sort(([x], [y]) => cmp(x, y));
    out += "\n# Actions\n\n" + blank + head(["name", "class", "status", "behaviors", ...fes]) +
      acts.map(([n, r]) => row([n, r.class ?? "", r.status ?? "", (Array.isArray(r.behaviors) ? r.behaviors : []).join(", "), ...fes.map((u) => cell(n, r, u))])).join("");
  }
  return out;
}
