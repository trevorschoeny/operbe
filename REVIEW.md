# operbe 1.0.0-rc.2: for your review

Branch `v1`, not pushed, not published. Nothing in Chugg has been changed.

## What changed since rc.1

Chugg Lead reviewed rc.1 independently and found 13 problems; all are fixed, each with a test (`test/review.ts`, `test/rename.ts`). The ones that mattered:
- **One header line could break the host process.** `constructor.keys: x` overwrote `Object.keys`. Every map built from a file now has no prototype.
- **A change could loosen its own CI gate.** diff now judges every change by the old version's rules. Loosening a rule is itself reported, and is breaking when the rule was. Demoting a firm behavior to rough no longer hides its changes.
- **The digest could change with no change reported.** Profile sections and fields are now reported, and a catch-all (`description.changed`) covers anything else. A test checks the rule on every conformance case and a set of mutations.
- **Description files were trusted.** diff now recomputes the digest and refuses a file whose body was edited.
- **A mistyped path printed a real-looking digest.** Every command now exits 2 when the folder has no `operbe.md`.

Testing on fake repos found one more: a merge conflict left in a file showed up only as confusing header errors. It is now `operbe/conflict`. The full results are in the team drive, `research/fake-repo-tests.md`.

The CHANGELOG has the full list.

## What v1 is

operbe moves from a Python check script to an npm package, `operbe`. It has one TypeScript core and one command, and it still knows nothing about Chugg, Mycelium, git or jj.

| Command | What it does |
|---|---|
| `operbe check` | Checks the records. Problems come with file and line, and a summary such as `82 errors · 47 gaps · behaviors 0/229 firm`. |
| `operbe index` | Prints the behavior index and coverage table on demand. They are no longer committed, so parallel changes stop conflicting on them. |
| `operbe new` | Starts a record from its template. A behavior gets the next free id. |
| `operbe describe` | Gives everything as one JSON object, with a digest: the same files give the same digest on any machine. |
| `operbe diff` | Says what changed between two versions, and ranks each change as breaking, warning or info. |
| `operbe reconcile` | Compares the records with the names the code really has, such as the Graph's operations. |
| `--at <rev>` | Reads any jj revision instead of the folder. |

Architectures such as Chugg declare their own fields in `chugg/architecture.md`, and operbe checks them. The exact rules are in `skills/operbe/references/formats.md`.

## Try it in 3 commands

```
cd ~/Code/operbe && npm install && npm run check        # all 10 checks
npx -y --package ./release/operbe-1.0.0-rc.2.tgz operbe index skills/operbe/example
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
- delete `behaviors/INDEX.md`, `behaviors/COVERAGE.md` and `client-actions/INDEX.md`;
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
