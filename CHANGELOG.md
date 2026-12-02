# Changelog

## 1.0.0-rc.3 (2026-12-02)
The model, made clear (Trevor, 2026-12-02). Breaking for projects on rc.2; `operbe check` names each old name it finds (`operbe/renamed`). Description format `operbe.description/1` is kept, and freezes at 1.0.0.
- **Front ends are everything that acts for a person:** native apps, the web, a command line a person types into, an assistant over MCP, an API's Actions. The profile's `uis` is now `front-ends`, and every front end keeps a coverage file.
- **Behaviors are every front end's contract**, not UIs' only. They describe front ends (their actions and screens); actions call operations. The lists are two relationships, never a line. A behavior's `operations` is the operations whose outcome it describes; an action's is the operations it calls.
- **Client actions are actions**, everywhere: the folder `actions/`, the profile's `actions:`, a behavior's `actions: none`, the description's `actions`, diff kinds `action.*`, `operbe new action`, `reconcile --kind action --front-end <name>` (was `--ui`).
- **Groups:** the profile's `groups:` names sets of front ends, one indented `name: [a, b]` line each (`screens: [phone, desktop, web]`); `applies-to` takes `all`, a group, or a list of front ends and groups. This is the header grammar's one indented field.
- **The two sets a surface offers:** Actions ("Use Actions to act for a person", `…/actions/<name>`; such a surface is a front end) and Operations ("Use Operations to build your own front end", `…/operations/<name>`). The profile's `operations-offered-on` names the surfaces that offer Operations. An MCP server offers Actions by default.
- **New rules:** `operbe/action-wider` (error: an action applies wider than the behaviors that describe it), `operbe/action-missing` (gap: a behavior, a show included, describes no action, or none on a front end it applies to), `operbe/groups`, `operbe/renamed`; an empty coverage file is a gap. Nothing is inferred: opting out is `applies-to`, `actions: none` or `not-here`. `operbe/not-carried` (inferred from a behavior's operations) is gone.
- **Renamed rule ids:** `operbe/client-actions-folder` is `operbe/actions-folder`; `operbe/coverage-ui` is `operbe/coverage-front-end`.
- **diff:** `profile.ui-added`/`-removed` are `profile.front-end-added`/`-removed`; new `profile.group-changed` (warning; a new group is info) and `coverage.file-added`/`-removed` (info, for a coverage file with no lines).
- **The skill** is rewritten to these words: a "How the three lists relate" section, `references/actions.md` (was `client-actions.md`), writing for every front end (behaviors.md §6), and the example now has an MCP front end and a `screens` group. A test (`test/words.ts`) fails on chain phrasing in the method's text.
- **Chugg:** `migrations/chugg/rename.ts` takes the Spec from rc.2 (or 0.2) to rc.3.

What a project on rc.2 does: rename the folder `client-actions/` to `actions/`; in `operbe.md`, write `front-ends:` for `uis:` and `actions:` for `client-actions:`, and add `groups:` if any behavior is about a screen; on behaviors, write `actions: none` for `client-actions: none`; run `npx operbe check` and work through the new `action-missing` gaps.

## 1.0.0-rc.2 (2026-11-30)
Fixes from Chugg Lead's independent review of rc.1, and from testing on fake repos.
- **Keys from files never touch JS objects' prototypes.** Every map built from a project's text has no prototype, so a header such as `constructor.keys: x` can't overwrite `Object.keys` in the host process.
- **diff judges by the old side.** Declared diff rules come from side `a`; a declaration that loosens is `architecture.loosened` (at least a warning, breaking if the rule was); rough softens only a record that was rough before, and firm → rough is `<kind>.demoted` (warning).
- **The digest never changes silently:** profile sections and `ext` fields are reported, and `description.changed` (warning) catches the rest.
- **Description files are checked:** format, findings, and the digest recomputed from the body (`parseDescription`); bodies are compared as JCS, so key order is no change.
- **A root with no `operbe.md`, or no such folder, exits 2** on every command.
- **check bounds `form`** to a safe integer.
- Known deviations may wrap onto several lines; several with one name are numbered. A removed or unknown `risk`, and a behavior's `applies-to` or `operations` changing, are warnings.
- A byte-order mark is dropped; `## ` in a code fence is text; `\|` is a pipe in a coverage cell; a profile can't make operbe read outside the project (`operbe/path`); a `when` field nobody has and a field declared twice are `operbe/declaration` errors; finding messages hold no line numbers.
- A file with conflict markers in the folder is `operbe/conflict`, as it already was at a jj revision.
- reconcile: a record with a `--via` field answers only for the names it lists.
- rename.ts (Chugg): leaves unclosed headers and byte-order-marked files alone and counts them; never overwrites an existing `chugg/architecture.md`.

## 1.0.0-rc.1 (2026-11-30)
operbe becomes an npm package, `operbe`: one TypeScript core (read, check, reconcile, describe, diff), the `operbe` command, and the skill. `check.py` is gone.
- **The command:** `operbe check | index | new | describe | diff | reconcile | schema`, with `--at <rev>` (jj) on check, describe, index and diff. Output and exit codes are API (formats.md, "The command line").
- **The header grammar is written down** (formats.md), and its traps are errors with line numbers: duplicate keys, ` #` cutting a value, quoted values, bad lists, non-NFC text, unknown unprefixed fields.
- **Architectures** declare their fields in `<arch>/architecture.md` (required, required-when, allowed values, diff rules); operbe checks them.
- **The description:** one JSON object with a hashed body (RFC 8785, SHA-256), a JSON Schema and conformance cases. **Diff** ranks every change as breaking, warning or info.
- **Known deviations have keys:** start each with the backticked name it is about; `diff` matches by it, so a reworded deviation is a `profile.deviation-changed` warning, not a breaking addition.
- **reconcile** compares the records with the names the code has.
- New rules: a query is always `safe-to-repeat: yes`; the profile says `operbe: 1`.

What a project on 0.2 does: set `operbe: 1`; put each architecture's fields under its prefix (`chugg.op`) and list it in `architectures`; take the quotes off header values; delete the generated `INDEX.md` and `COVERAGE.md` files; run `npx operbe check`.

## 0.2.1 (2026-11-23)
- Fixed: the guide let a project class a view that also sends a change as a `show` by recorded decision, but the format and the check forbade it. A `show` may now list a change when its `show-because` says why; the check refuses `show-because` anywhere else.

## 0.2 (2026-11-23)
Still experimental.
- Client actions: an optional third list. A client action is something a UI can be asked to do on its own screen, by a command palette, a shortcut or an assistant. Three classes (show, prepare, do), stated inputs, five results, the same-as-by-hand rules, when to use client actions and when operations, and ways to reach a screen from outside.
- Formats: the client action record; `client-actions` in the profile; `client-actions: none` on a behavior; client action lines in a UI's coverage file; a generated client action index.
- The check validates client actions. It refuses a class that disagrees with the operations listed, an input that isn't stated, and a list written without brackets. It reports unbuilt actions and uncarried behaviors as gaps.
- Operations: where a project keeps client actions, every change records who asked.
- Fixed in the check: a list field written without brackets was read as empty; `form` accepted characters that aren't plain digits.
- A project on 0.1 that keeps no client actions needs no change.

## 0.1 (2026-11-22)
First version. Everything is experimental: no rule has yet been proven on two projects.
- Operations: definition, three classes, the five reasons for a named change, split and merge tests, declared facts.
- Behaviors: definition (anything the designer wants to hold true in a UI; UIs only), one behavior one decision, record format, coverage.
- Formats, the check script, an example project.
