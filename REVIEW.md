# operbe 1.0.0-rc.3: for your review

Branch `rc3`, off `main`. Not pushed, not tagged, not published. Nothing in `~/Projects/Chugg` was changed.

## What changed since rc.2

Trevor clarified the model on 2026-12-02, and rc.3 makes operbe say it, in the method and in the code:
- **Front ends are everything that acts for a person:** native apps, the web, a command line a person types into, an assistant over MCP, and an API's Actions.
- **Behaviors are the parity contract for every front end**, not only UIs. A front end never uses operations directly: its actions call them.
- **Two relationships, not a line:** behaviors describe front ends (their actions and screens), and actions call operations.
- **One word per concept:** "client actions" are "actions", inside and out.
- **An API or MCP server offers two sets:** Actions (which make it a front end) and Operations (offered on purpose, still guarded by `needs`).

### Every breaking rename (Chugg migrates from this list)

| Was (rc.2) | Is (rc.3) | Where |
|---|---|---|
| `uis: [a, b]` | `front-ends: [a, b]` | profile |
| (none) | `groups:` then `  screens: [a, b]` | profile, optional; the one indented header field |
| (none) | `operations-offered-on: [api]` | profile, optional |
| `client-actions: <folder>` | `actions: <folder>` | profile |
| folder `client-actions/` | folder `actions/` | project |
| `client-actions: none` | `actions: none` | behavior header |
| `on: client-action` | `on: action` | an architecture's `## Fields` table |
| body key `client-actions`; profile `uis` | `actions`; profile `front-ends`, `groups`, `operations-offered-on` | description body (format stays `operbe.description/1`, so digests change) |
| derived `used-by.*.client-actions`, `statuses.client-actions`, `client-actions` | `used-by.*.actions`, `statuses.actions`, `actions` | description `derived` |
| `client-action.*` diff kinds | `action.*` | diff |
| `profile.ui-added`, `profile.ui-removed` | `profile.front-end-added`, `profile.front-end-removed` | diff |
| `operbe/client-actions-folder` | `operbe/actions-folder` | rule id |
| `operbe/coverage-ui` | `operbe/coverage-front-end` | rule id |
| `operbe/not-carried` | removed; see `operbe/action-missing` | rule id |
| `operbe new client-action <name>` | `operbe new action <name>` | command line |
| `reconcile --kind client-action --ui <ui>` | `reconcile --kind action --front-end <name>` | command line |
| `ReconcileQuery { kind: "client-action", ui }` | `{ kind: "action", frontEnd }` | TypeScript |
| `Model.uis`, `Model.clientActions`, `folders.clientActions`, `Counts.clientActions`, record kind `"client-action"` | `Model.frontEnds` (+ `Model.groups`), `Model.actions`, `folders.actions`, `Counts.actions`, `"action"` | TypeScript |
| summary `client actions 0/159 firm` | `actions 0/159 firm` | `operbe check` output |
| `references/client-actions.md`, `templates/client-action.md` | `references/actions.md`, `templates/action.md` | skill |

Every old name in a project's profile, folders and behaviors gives one `operbe/renamed` error that names the new one (the old name is still read, so nothing else cascades). In an architecture declaration, `on: client-action` is an `operbe/declaration` error listing `operation, behavior, action`.

**The description format stays `operbe.description/1`.** 1.0.0 isn't released and nobody has stored a digest, so rc.3 changes the body in place (the same files give a new digest). Format 1 freezes at 1.0.0: from then on, any change to the body is a new format. On the command line, `--ui`, `--kind client-action` and `new client-action` exit 2 naming the new form.

### New rules
- `operbe/action-wider` (error): an action applies to a front end that no behavior describing it applies to.
- `operbe/action-missing` (gap): a behavior that isn't retired and doesn't say `actions: none` describes no action (one gap), or describes some but none on a front end it applies to (one gap per front end). Shows included; nothing is inferred from a behavior's operations. Opting out is only `applies-to`, `actions: none` or a `not-here` coverage line.
- `operbe/groups` (error): a group naming something that isn't a front end, named like a front end or `all`, or not written as the map.
- An empty coverage file is a gap (`operbe/coverage-missing`), as a missing one already was.
- diff: `profile.group-changed` (warning; a new group is info), `coverage.file-added`/`-removed` (info).

### The example
`skills/operbe/example` now has `front-ends: [phone, desktop, mcp]`, `groups: screens: [phone, desktop]` and `operations-offered-on: [api]`. Its check: `0 errors · 4 gaps · behaviors 2/5 firm · actions 4/4 firm`. Two of the gaps are B-0004 describing no action on desktop and on mcp. That is on purpose (its Decisions say so): it shows the new gap. Don't "fix" it by widening `start-retitle`.

### How it was checked
- `npm run check`: 12 checks, all pass. New: `test/front-ends.ts` (every new rule, rename and opt-out) and `test/words.ts` (fails on "ends in", "carries out", "carry out", "straight to operations", "UIs only", "client action" in the skill, README, schema and code; its allowlist is empty).
- Parity with operbe 0.2's check.py is kept: 363 of 363 worlds give the same findings, read through an explicit word map (`test/parity.ts`).
- Fake repos: all scenarios re-run on the packed tarball, plus six new ones (`research/fake-repo-tests.md` in the team drive, "rc.3"). They found two diff levels to fix, both fixed with tests.
- The Chugg migration, on /tmp clones (below).

### The Chugg migration, step 2
`node migrations/chugg/rename.ts <spec root>` now goes from 0.2 or rc.2 to rc.3, and a second run changes nothing. On Chugg Spec at `2f4746c` (a /tmp clone):
- rc.3 before: `8 errors · 82 gaps`, all eight `operbe/renamed`. After: `0 errors · 82 gaps · behaviors 0/242 firm · actions 0/159 firm`.
- Edits: the folder `client-actions/` → `actions/`; `client-actions: client-actions` → `actions: actions`; `uis: [phone, desktop, web]` → `front-ends: [phone, desktop, web]` plus `groups:` / `  screens: [phone, desktop, web]`; six behaviors' `client-actions: none` → `actions: none`, alignment kept.
- **New gaps, Chugg's work (not errors to hide):** 21 behaviors describe no action (rc.2 reported none, because it only looked at firm behaviors that send a change). 16 are views, many of them cross-cutting rules (B-0092 "Never by colour alone", B-0093 "A plain alternative to every gesture", B-0094 "Dates in words") that probably want `actions: none` or `applies-to: screens`. The others: B-0084, B-0088, B-0089, B-0090, B-0091, B-0139, B-0152, B-0190, B-0215, B-0217, B-0218, B-0231, B-0233, B-0234, B-0252, B-0254, B-0255, B-0256.
- **Also Chugg's:** Spec's Decisions still say "Other front ends, which have no behaviors: an MCP server…". Under rc.3 an MCP server is a front end, so Chugg would add `mcp` to `front-ends` when it is real, and see its gaps. Chugg Runtime pins `operbe: 1.0.0-rc.2`; its `checks/operbe.ts` uses only `reconcile({ kind: "operation" })`, so it needs no code change, only the bump with the Spec migration.
- `prove.sh` re-runs all of this; Chugg Graph is gone from `~/Projects/Chugg` (it became Chugg Runtime), so its Graph part now runs only where it still exists.

## What v1 is

operbe moves from a Python check script to an npm package, `operbe`. It has one TypeScript core and one command, and it still knows nothing about Chugg, Mycelium, git or jj.

| Command | What it does |
|---|---|
| `operbe check` | Checks the records. Problems come with file and line, and a summary such as `0 errors · 82 gaps · behaviors 0/242 firm · actions 0/159 firm`. |
| `operbe index` | Prints the behavior index and coverage table on demand. They are no longer committed, so parallel changes stop conflicting on them. |
| `operbe new` | Starts a record from its template. A behavior gets the next free id. |
| `operbe describe` | Gives everything as one JSON object, with a digest: the same files give the same digest on any machine. |
| `operbe diff` | Says what changed between two versions, and ranks each change as breaking, warning or info. |
| `operbe reconcile` | Compares the records with the names the code really has, such as the Graph's operations. |
| `--at <rev>` | Reads any jj revision instead of the folder. |

Architectures such as Chugg declare their own fields in `chugg/architecture.md`, and operbe checks them. The exact rules are in `skills/operbe/references/formats.md`.

## Try it in 3 commands

```
cd ~/Code/operbe && npm install && npm run check        # all 12 checks
npx -y --package ./release/operbe-1.0.0-rc.3.tgz operbe index skills/operbe/example
sh migrations/chugg/prove.sh                            # the Chugg migration, on /tmp copies
```

`release/` isn't committed. In a fresh clone, run `npm pack --pack-destination release` first.

## What the Chugg migration will do

The migration is a reviewed script plus two files, all in `migrations/chugg/`:

| File | What it is |
|---|---|
| `rename.ts` | It edits only the header lines, so comments and alignment survive, and running it twice changes nothing. It:<ul><li>sets `operbe: 1`;</li><li>declares `chugg` in the profile;</li><li>prefixes Chugg's fields: `blocks`, `rooms`, `tells`, `expands-to`, `offline`, `done-at`, `approve`, `kind`, `ribbon` → `chugg.*`;</li><li>takes the quotes off values such as `"*.copy"`;</li><li>writes `approve: yes, to widen` as `chugg.approve: yes  # only to widen`.</li></ul> |
| `architecture.md` | The draft `chugg/architecture.md`: which Chugg fields are required when, and their allowed values. |
| `graph/checks/operbe.ts` | Chugg Graph's operbe check, reduced to one `reconcile` call. |
| `prove.sh` | Runs all of it on fresh `/tmp` clones and compares the results. |

On the Spec at `1ecd864`:
- **Errors:** 1,021 before, 82 after. Every remaining error is a field that Chugg's own declaration requires:
  - `offline`, `done-at` and `approve`: 15 each;
  - `expands-to`: 18;
  - `rooms`: 16;
  - `tells`: 3.
- **Gaps:** 29 rough behaviors lack `chugg.ribbon`. Those are gaps, not errors.
- **The Graph:** it finds the same results as before the migration.

After your yes, the migration would also:
- delete the generated `INDEX.md` and `COVERAGE.md` files (done in Chugg Spec at `31dd908`);
- move the Graph from the `file:` link to the published package.

## Open items for Chugg Lead

1. **GraphOp graph names.** The Swift app's `GraphOp` sends bare verbs (`"send"`), and its graph names (`room.send`) exist only in comments. The app can be reconciled once each case exposes its graph name as data, for example a `graphName`.
2. **13 known deviations were added** between `be881b4` (an empty list) and `1ecd864` (the whole diff under rc.2: 22 breaking · 90 warning · 395 info), over four commits (`e3a849e` 3, `21bce16` 5, `9492305` 4, `cfc7b88` 1). The method says this list may only shrink, so `operbe diff --fail-on breaking` flags them. Three more edits on the way were rewordings of existing deviations (`c90f0cc` 2, `8f8eea6` 1): `diff` matches a deviation by the backticked name it starts with, so these show as `profile.deviation-changed` warnings, not breaking additions.
3. **A `chugg.op` diff rule.** 46 new `chugg.op` bindings show up as unclassified. The likely fix is a `chugg.op | added | info` row in `chugg/architecture.md`.
4. **The Graph and the Spec disagree on names.** Neither the migration nor v1 created these; they are carried over.
   - 4 names cross in the Graph with no record: `call`, `*.follow`, `agent.set-works-on`, `chart.add-position`.
   - 57 operation records have nothing in the Graph yet.

## On your approval

1. Push `v1`, merge it, and publish `operbe@1.0.0` to npm.
2. Run `node migrations/chugg/rename.ts ~/Projects/Chugg/"Chugg Spec"` and delete the three generated files. This is Chugg's step, with Chugg Lead.
3. Point the Graph at the published package and drop in `graph/checks/operbe.ts`.
