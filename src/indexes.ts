// renderIndex: the behavior index, the coverage table and the client action index, as markdown.
// operbe ≤ 0.2 committed these as INDEX.md and COVERAGE.md; they changed with every behavior edit
// and made parallel changes conflict, so v1 prints them on demand (`operbe index`) instead.
// Built from the description's body, so it shows exactly what describe would.
import { body } from "./describe.ts";
import type { Model } from "./read.ts";

type Obj = Record<string, any>;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function renderIndex(m: Model): string {
  const b = body(m) as Obj;
  const uis: string[] = b.profile?.uis ?? [];
  const applies = (r: Obj, ui: string) => r["applies-to"] === "all" || (Array.isArray(r["applies-to"]) && r["applies-to"].includes(ui));
  // A coverage cell: the value, blank if the UI hasn't built it yet, n/a if it doesn't apply.
  const cell = (id: string, r: Obj, ui: string) => b.coverage?.[ui]?.[id]?.value ?? (applies(r, ui) ? "" : "n/a");
  const row = (cells: (string | number)[]) => `| ${cells.join(" | ")} |\n`;
  const head = (cols: string[]) => row(cols) + `|${"---|".repeat(cols.length)}\n`;
  const blank = "Blank = not yet built. n/a = doesn't apply to that UI.\n\n";

  const behaviors = Object.entries<Obj>(b.behaviors ?? {}).sort(([x], [y]) => cmp(x, y));
  let out = "# Behaviors\n\n" + head(["id", "name", "status", "form"]) +
    behaviors.map(([id, r]) => row([id, r.name ?? "", r.status ?? "", r.form ?? ""])).join("");
  out += "\n# Coverage\n\n" + blank + head(["id", "name", ...uis]) +
    behaviors.map(([id, r]) => row([id, r.name ?? "", ...uis.map((u) => cell(id, r, u))])).join("");
  if (b["client-actions"]) {
    const acts = Object.entries<Obj>(b["client-actions"]).sort(([x], [y]) => cmp(x, y));
    out += "\n# Client actions\n\n" + blank + head(["name", "class", "status", "behaviors", ...uis]) +
      acts.map(([n, r]) => row([n, r.class ?? "", r.status ?? "", (Array.isArray(r.behaviors) ? r.behaviors : []).join(", "), ...uis.map((u) => cell(n, r, u))])).join("");
  }
  return out;
}
