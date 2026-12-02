# Chugg onto operbe 1

Step 1 ran on the real Spec at `31dd908`. Step 2 waits for rc.3's approval; it has been run only on /tmp clones.

1. **Spec**: `node migrations/chugg/rename.ts <spec root>`. It runs from 0.2 or from rc.2 (Spec `31dd908` on) to rc.3; step 2 (rc.3) renames `client-actions/` to `actions/`, `client-actions:` to `actions:`, `uis:` to `front-ends:` with `groups:` / `  screens: [phone, desktop, web]`, and `client-actions: none` to `actions: none`. Step 1 (rc.2): It sets `operbe: 1`, makes sure `architectures` lists `chugg` (Specs before 2026-11-29 had no such line), prefixes Chugg's fields with `chugg.`, unquotes header values, rewrites `approve: yes, to widen`, and writes `chugg/architecture.md` from `architecture.md` here. Headers only; running it twice changes nothing.
2. **Graph**: depend on the published `operbe` instead of `file:`, and replace `checks/operbe.ts` with `graph/checks/operbe.ts` here (one `reconcile` call).

Step 2, proven on a /tmp clone of Spec `2f4746c`, 2026-12-02: `8 errors · 82 gaps` (all `operbe/renamed`) before, `0 errors · 82 gaps · behaviors 0/242 firm · actions 0/159 firm` after; a second run changes nothing. The 21 `operbe/action-missing` gaps among the 82 are Chugg's work (REVIEW.md lists them).

Step 1, proven on /tmp clones (Spec 1ecd864, Graph 37c8a4f), 2026-11-30:
- Spec check: 1,021 errors before; 82 after, all `chugg/field-missing` (offline, done-at, approve 15 each; expands-to 18; rooms 16; tells 3), plus 29 rough behaviors missing `chugg.ribbon` as gaps.
- Graph: the same 4 unlisted graph names and the same 57 unbuilt records as the 0.2 check.
- Diff (step 4): Spec be881b4 against 1ecd864, both migrated: 22 breaking · 89 warning · 396 info (rc.2: 22 · 90 · 395; a behavior's `operations` changing is now a warning) (9 operations removed, 13 known deviations added).

**Chugg Graph is becoming Chugg Runtime** (`engine/` → `language/`, the `Graph` class renamed). `graph/checks/operbe.ts` imports `../engine/engine.ts` and `Graph`, so that import changes with the rename. Chugg's Runtime agent owns that file once it lands in Chugg; this copy is left as it is until then.
