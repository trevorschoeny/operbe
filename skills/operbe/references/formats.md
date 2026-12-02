# Formats

*Part of operbe. This is the exact form of every file operbe asks a project to keep, and of what the `operbe` command reads and prints. These are the only parts of operbe that are checked (`operbe check`). Blank copies are in `templates/`; `operbe new` fills them in.*

## Contents
- Where things live
- 1. The profile: `operbe.md`
- 2. An operation
- 3. A behavior
- 4. An action
- 5. Coverage
- 6. Architecture declarations
- 7. The description
- 8. Diff
- 9. The command line

All files are plain text: a short header between `---` lines, then sections that each start with `## `.

### The header grammar

The header is the lines between a first line `---` and the next line `---`. Each line is one of:

| Line | Meaning |
|---|---|
| blank | nothing |
| `key: value` | a field. The value is the rest of the line, trimmed. It may be empty. |
| `key: [a, b, c]` | a list field. Items are split at every comma and trimmed, so an item can't hold a comma. `[]` is the empty list. |

- **A key** is lowercase words joined by hyphens (`taken-back-by`). An architecture's field takes its prefix: one lowercase label and a dot (`chugg.op`). Unprefixed keys are operbe's own; `operbe.` is reserved.
- **A comment** starts at ` #` followed by a space or the line's end, and runs to the end of the line.
- **Nothing else.** No quotes (a value is taken as written), no value over several lines, and no indentation, with one exception: the profile's `groups` is the line `groups:` followed by indented `name: [a, b]` lines, one per group. An indented line anywhere else is a header-line error.
- Line endings may be LF or CRLF; they are read as LF. A byte-order mark at the start of a file is dropped. Text should be Unicode NFC.
- **Sections** start at a `## ` line, except inside a fenced code block (```` ``` ```` or `~~~`).

Each of these is an error, reported with its line, and is never silently read some other way:

| Rule | What it catches |
|---|---|
| `operbe/header-line` | a line that isn't blank or `key: value` with a valid key (an indented line, a `# note` line) |
| `operbe/duplicate-key` | a key set twice; the first is kept |
| `operbe/comment-cuts-value` | ` #` followed by something other than a space (`issue #12`): it still starts a comment, so the value is cut there |
| `operbe/list-syntax` | a value starting `[` that doesn't end `]` (often a comment cut it), or an empty list item |
| `operbe/quoted-value` | a value or list item in quotes; quotes would be kept as part of it |
| `operbe/not-nfc` | a line that isn't Unicode NFC |
| `operbe/unknown-field` | an unprefixed key that operbe doesn't define for that kind of file |
| `operbe/undeclared-architecture` | a prefixed key whose architecture isn't listed in the profile's `architectures` |
| `operbe/conflict` | a file with conflict markers (a line starting `<<<<<<<`), from a merge left unresolved |
| `operbe/path` | a profile folder with `..` or an absolute path, or a front end or architecture name with a slash or starting with a dot: it would be read from outside the project, so it isn't read |
| `operbe/renamed` | a name from before 1.0.0-rc.3: `uis` (now `front-ends`), `client-actions` in the profile or on a behavior (now `actions`), or a `client-actions/` folder (now `actions/`). The message names the new one. |

## Where things live

By default, at the project's root:

```
operbe.md                    the project's profile
operations/<name>.md         one file per operation
behaviors/<id>.md            one file per behavior
behaviors/coverage/<fe>.md   one file per front end
actions/<name>.md            one file per action (optional list)
```

A project may move the folders; it says where in `operbe.md`.

## 1. The profile: `operbe.md`

```
---
operbe: 1
operations: operations            # folder of operation records
behaviors: behaviors              # folder of behavior records
actions: actions                  # folder of action records; leave the line out if the project keeps none
front-ends: [phone, desktop, mcp] # everything that acts for a person
groups:                           # named groups of front ends, one indented line each
  screens: [phone, desktop]
operations-offered-on: [api]      # surfaces that offer the Operations set; leave the line out if none
---

## Decisions
What this project chose where operbe leaves the choice open.

## Known deviations
Rules of operbe this project doesn't yet follow, one per line. This list may only shrink.
```

Each deviation is one bullet (`- `), and may wrap onto the lines after it. Start each deviation with the backticked name it is about, e.g. `` `*.make-when` (Chugg Graph) takes … ``. That name is the deviation's key: `operbe diff` matches deviations across two versions by it, so rewording one is a change, not a removal plus an addition. When several deviations start with the same name, they are matched in order (`` `foo` ``, then `` `foo` #2 ``). A deviation with no leading backticked name is matched by its whole text.

| Field | Rule |
|---|---|
| `operbe` | The version of the method the project follows: `1`. A build of operbe reports any version it doesn't read. |
| `operations`, `behaviors` | Folders, relative to this file. |
| `actions` | Optional. A folder, relative to this file. A project without the line keeps no actions, and nothing about them is checked. |
| `front-ends` | Names of the project's front ends: everything that acts for a person, whether it has a screen (a native app, the web app) or not (a command line, an MCP server, an API that offers Actions). Behaviors describe each one, and each keeps a coverage file. `[]` if there are none yet. |
| `groups` | Optional. Named groups of front ends: the line `groups:`, then one indented `name: [a, b]` line per group, such as `  screens: [phone, desktop, web]`. Every item is a name from `front-ends`. A group's name is not a front end's name, and not `all`. A behavior or action may name a group in `applies-to`. Anything else about groups is an `operbe/groups` error. |
| `operations-offered-on` | Optional. A list of the surfaces (an API, an MCP server) that offer the project's Operations set to outsiders (`actions.md`, section 10). The names are the project's own; a surface that also offers Actions is a front end, listed under `front-ends` by the same name. |
| `architectures` | Optional. A list of the architectures whose prefixed fields the project's records carry, e.g. `[chugg]`. |
| Decisions | Required section; may be empty. |
| Known deviations | Required section; may be empty. |

## 2. An operation: `operations/<name>.md`

The file name is the operation's name.

```
---
name: archive-conversation
class: change                 # query | change | signal
named-because: restricted-state
needs: may change the conversation
safe-to-repeat: yes           # yes | no
taken-back-by: unarchive-conversation
risk: changes                 # reads | changes | destroys | changes-rights
many-at-once: none            # none | all-or-nothing | per-item
---

## Sentence
Archive {conversation}.

## Holds only if
The conversation is not already archived.
```

| Field | Rule |
|---|---|
| `name` | Lowercase words joined by hyphens: a verb, then the thing. Unique. Same as the file name. |
| `class` | Exactly one of `query`, `change`, `signal`. |
| `named-because` | Changes only. Leave empty for a generic change. Otherwise one of: `side-effect`, `different-right`, `together`, `restricted-state`, `intent`. |
| `needs` | The one right it requires, in the project's own words. `nothing` if open to all callers. |
| `safe-to-repeat` | `yes` if sending it twice has the effect of once. A query is always `yes`. |
| `taken-back-by` | The operation that undoes it, `itself` if calling it again with the old value undoes it, or `nothing`. |
| `risk` | Exactly one. A query is always `reads`. |
| `many-at-once` | `none` unless this operation is the batch form. |
| Sentence | Required. One sentence, inputs in `{braces}`. |
| Holds only if | Required. The precondition as a meaning. `Always.` if there is none. |

A project that defines its operations in an interface language may keep these facts there instead, as long as each operation still has one file here naming it (the header alone is enough) so that behaviors can refer to it.

## 3. A behavior: `behaviors/<id>.md`

The file name is the behavior's id.

```
---
id: B-0031
name: Profile bubble
status: firm                  # rough | firm | retired
form: 1
applies-to: all               # all, a group, or [phone, desktop]
operations: []                # the operations whose outcome it describes
replaced-by:                  # an id; only when retired
---

## Statement
...

## Examples
- **Usual.** ...
- **Edge.** ...

## Changes
- form 1: first version.
```

| Field | Rule |
|---|---|
| `id` | `B-` and a number. Permanent, never reused. Same as the file name. |
| `name` | Short and unique. |
| `status` | `rough` (still being worked out), `firm` (at least one real front end has built it and it reads the same to everyone) or `retired` (no longer wanted). |
| `form` | A whole number, 1 or more. It goes up when the meaning changes, and stays put for wording fixes. |
| `applies-to` | `all`, a group's name, or a list of front ends and groups from the profile. |
| `operations` | The operations whose outcome it describes: names that exist in the operation list. A reference, not a step. May be empty. |
| `replaced-by` | Required when `retired`; otherwise empty. |
| `actions` | Optional. `none` says this behavior describes no action, because there is nothing to ask for (a placement, a look, a gesture) or because the designer chose not to offer it; a comment on the line says which. The check then doesn't look for its actions. |
| Statement | Required. |
| Examples | Required. At least two, each a list item. A `rough` behavior may have fewer. |
| Changes | Required. One list item per form, newest first. |

Optional sections, only under these names: **Flow**, **Appears when**, **Usable when**, **Undo**, **Differs on** (a front end where the same rule takes another form). No other sections.

Order: Statement, then any optional sections, then Examples, then Changes.

## 4. An action: `actions/<name>.md`

Only in a project whose profile has an `actions` line. The file name is the action's name.

```
---
name: archive-conversation
class: do                     # show | prepare | do
status: firm                  # rough | firm | retired
form: 1
behaviors: [B-0001]           # the behaviors that describe it; at least one
operations: [archive-conversation]   # the operations it calls
available-when: the conversation is not already archived and I may change it
applies-to: all               # all, a group, or [phone, desktop]
replaced-by:                  # an action's name; only when retired
---

## Sentence
Archive {conversation}.

## Inputs
- conversation: a conversation, by its id. Needed.

## Result
- done: the conversation has left the active list, and Undo is offered.
- started: offline; it is marked as waiting and completes when the connection returns.
- refused: says why, and nothing changed.
```

| Field | Rule |
|---|---|
| `name` | Lowercase words joined by hyphens: a verb, then the thing. Unique among actions, and never changed. It may be the same as an operation's name. |
| `class` | Exactly one of `show`, `prepare`, `do`. |
| `status` | `rough`, `firm` or `retired`, with the same meanings as for a behavior. |
| `form` | A whole number, 1 or more. It goes up when the class, the inputs, the operations, the condition or the results change in meaning. |
| `behaviors` | The behaviors that describe it: a list of ids that exist, are not retired, and don't say `actions: none`. At least one. |
| `operations` | The operations it calls: a list of names from the operation list. A `show` lists only queries. A `do` lists at least one change or signal, unless it is local. |
| `show-because` | Only on a `show` that lists a change: why the project decided this change is a consequence the person has already agreed to, naming the decision in `operbe.md`. Without it, a `show` lists only queries. |
| `local` | Optional. `yes` on a `do` that commits something on the device alone and so lists no change. |
| `available-when` | The condition in words, or `always`. "I" is the person at the screen. |
| `applies-to` | `all`, a group's name, or a list of front ends and groups from the profile. No wider than the behaviors that describe it. |
| `replaced-by` | Required when `retired`; otherwise empty. |
| Sentence | Required. One sentence, every input in `{braces}`. |
| Inputs | Required when the sentence has inputs. One list item for each, starting with the name in the braces and a colon: what it is, how a caller names it, the values allowed if they are few, and whether it is needed. |
| Result | Required. One list item for each result that can happen, starting with `done`, `refused`, `waiting`, `started` or `unknown` and a colon. `done` is always there. |

Optional section: **Unavailable**, the reasons it can't run, in the behavior's own words, one per list item.

Order: Sentence, Inputs, Unavailable, Result.

Behaviors and actions are checked against each other (`actions.md`, section 9). Nothing is inferred from a behavior's operations or its wording; opting out is only what the records say (`applies-to`, `actions: none`, `not-here`):

| Rule | Level | When |
|---|---|---|
| `operbe/action-wider` | error | an action applies to a front end that no behavior describing it applies to |
| `operbe/action-missing` | gap | a behavior that isn't retired and doesn't say `actions: none` describes no action; or describes some, but none that applies to a front end the behavior applies to (one gap per front end) |
| `operbe/behavior-not-callable` | error | an action names a behavior that says `actions: none` |

A project with no `actions` line keeps no actions, and none of these apply.

## 5. Coverage: `behaviors/coverage/<fe>.md`

One file per front end, named as in the profile. A front end with no coverage file, or one with no lines, has built nothing yet: a gap (`operbe/coverage-missing`).

```
# Coverage: phone

| id | value | form | note |
|---|---|---|---|
| B-0031 | honours | 1 | |
| B-0032 | differs | 1 | Undo appears only after a delay; being fixed. |
| B-0040 | not-here | | No room on this screen size. Decided by the designer. |
| archive-conversation | honours | 1 | |
```

| Column | Rule |
|---|---|
| `id` | A behavior that applies to this front end, or the name of an action that does. At most one line each. Any other line is ignored. |
| `value` | `honours`, `differs`, `limited` or `not-here`. A behavior with no line in the file hasn't been built on this front end yet. A `rough` behavior may have lines. |
| `form` | For `honours`, `differs` and `limited`: the form the front end was built against. |
| `note` | Required for `differs`, `limited` and `not-here`. |

## 6. Architecture declarations: `<arch>/architecture.md`

An architecture (Chugg, Mycelium) adds fields to records under its own prefix (`chugg.op`). With no declaration file, operbe takes those fields as written and checks nothing about them. A project that writes `<arch>/architecture.md` (a folder relative to the project root, one per name in the profile's `architectures`) has operbe check them:

```
---
architecture: chugg           # the same as the folder
format: 1
---

## Fields

| field | on | required | values |
|---|---|---|---|
| chugg.op | operation | no | |
| chugg.approve | operation | when class is change | [yes, no] |
| chugg.tells | operation | when class is [change, signal] | |

## Diff rules

| field | change | level |
|---|---|---|
| chugg.approve | changed | breaking |
```

| Column | Rule |
|---|---|
| `field` | With its prefix. |
| `on` | `operation`, `behavior` or `action`. |
| `required` | `yes`, `no`, `when <field> is <value>` or `when <field> is [a, b]`. `<field>` may be operbe's (`class`, `named-because`, `status`) or the architecture's. |
| `values` | Optional. A list of the values allowed; with none, the value is free text. A list field's every item must be one of them. |
| Diff rules: `change` | `added`, `removed` or `changed`. |
| Diff rules: `level` | `breaking`, `warning` or `info`. |

What check then reports:

| Rule | When |
|---|---|
| `<arch>/field-missing` | a required field is missing or empty. A gap on a `rough` record, otherwise an error. |
| `<arch>/field-value` | a value isn't in `values`. |
| `operbe/undeclared-field` | a field under the prefix that the declaration doesn't list for that kind of record. |
| `operbe/declaration` | a row of the declaration that can't be read; it is left out. |

Anything a table can't say is a check in code, which the host runs itself.

## 7. The description

`operbe describe` turns the files into one JSON object, for tools and other languages. They read it and never parse the markdown.

```
{
  "format":   "operbe.description/1",
  "body":     {...},          hashed
  "digest":   "sha256:...",   SHA-256 of the body's RFC 8785 (JCS) bytes
  "derived":  {...},          not hashed; may change with the tool
  "findings": [...]           not hashed; what check says
}
```

**The digest rule.** The same files give the same body bytes on any machine, from any folder, with any build that writes `operbe.description/1`. Any change to the rules below, even an added optional field, is a new format, and gives a new digest for the same files. A consumer keys on (`format`, `digest`).

**The body** holds what the files say, and nothing else:

| Part | What it holds |
|---|---|
| `profile` | `operbe`, `front-ends`, `groups` (by name, each a list of front ends, as written), `operations-offered-on`, `architectures` and `sections` (folders are where things are, not what they are, so they are left out). |
| `operations` | By name. Each operation's header fields, `sections`, `ext`, and `effect`: `reads` for a query, `changes` for a change, `passes` for a signal. |
| `behaviors` | By id. Header fields, `sections`, `ext`. |
| `actions` | By name. Header fields, `sections`, `ext`. Absent when the profile has no `actions` line. |
| `coverage` | By front end, then by behavior id or action name: `{value, form?, note?}`. A front end with no coverage file is absent. |
| `architectures` | By name, each declaration: `fields` sorted by (field, on), `diff-rules` sorted by (field, change). |

How it is normalized:

- **Header values** are kept as written: a string, or a list of strings in written order. `form` is an integer when it is a whole number. An empty value is the same as no field, and is left out.
- **Unknown unprefixed fields are left out** (check reports them). An architecture's field goes under `ext.<arch>.<rest of the key>`, as written: `chugg.op` is `ext.chugg.op`.
- **Sections** are a list of `{title, text}` in written order; text has LF line endings and is trimmed.
- **Records are keyed by name** (id for behaviors), never by file path. A record file with no header is left out.
- **Coverage rows** are those whose first cell is a behavior id or action name, with four cells; the first row for an id counts. `\|` is a pipe inside a cell.
- **`form`** is an integer when it is a whole number no bigger than 2^53 − 1; otherwise it stays text (and check reports it).
- **Unicode stays as written.** Text that isn't NFC is reported (`operbe/not-nfc`), not changed.
- **Bytes:** RFC 8785: object keys sorted by UTF-16 code units, no whitespace, integers only, UTF-8.

**`derived`**: `tool` (the build), `used-by` (which behaviors describe each operation's outcome, and which actions call it), `statuses` (firm, rough, retired per kind), `coverage` (per front end: honours, differs, limited, not-here, and unbuilt for applying, unretired behaviors with no row; a group in `applies-to` counts as its front ends), and per action its `class`, the highest `risk` among the operations it calls (reads < changes < changes-rights < destroys) and `irreversible` (one of its changes or signals has `taken-back-by: nothing`).

The JSON Schema is `schema/description.schema.json` in the package, and `operbe schema` prints it. The `conformance/` folder holds project folders with the exact body bytes and digest each must give.

## 8. Diff

`diff(a, b)` compares two descriptions (never the files), so the sides may come from anywhere: two commits, a release and a working copy. Each change is `{kind, record, field?, before?, after?, level, message}`. `record` always names the record (an operation's or action's name, a behavior's id, `profile`, an architecture's name). The levels:

| Level | Meaning |
|---|---|
| `breaking` | a caller or a front end built against `a` may now be wrong |
| `warning` | worth a look before it merges |
| `info` | recorded, nothing more |

| Kind | Level |
|---|---|
| `operation.removed` | breaking. A rename is a removal plus an addition: names are identities. |
| `operation.effect-changed` | breaking, with the effect `before` and `after`. A class change that changes the effect. |
| `operation.field-changed` | `safe-to-repeat` yes → no, and a higher `risk`: breaking. A `risk` removed or not one operbe knows, `needs`, `taken-back-by`, `many-at-once`, and a class change that keeps the effect: warning. Anything else: info. |
| `operation.section-changed` | `Holds only if`: warning. Other sections: info. |
| `action.removed` | breaking (callers ask for it by name) |
| `action.field-changed` | `class`: breaking. `operations`, `behaviors`, `available-when`: warning. |
| `action.retired` | warning |
| `behavior.removed` | warning (retire a behavior instead; ids are never reused) |
| `behavior.field-changed` | `applies-to`, `operations`: warning. Anything else: info. |
| `<kind>.demoted` | warning: a firm behavior or action made rough again; front ends built it as firm |
| `<kind>.form-up` | warning: front ends built against the old form are stale |
| `coverage.worse` | warning: a lower value (honours, limited, differs, not-here, then no row), unless the record itself left |
| `coverage.file-added`, `coverage.file-removed` | info: a front end's coverage file with no lines appeared or went (`record` is `profile`, `field` the front end) |
| `profile.deviation-added` | breaking: Known deviations, matched by key (§1), may only shrink |
| `profile.deviation-changed` | warning: a deviation with the same key was reworded; check it did not widen |
| `profile.front-end-removed` | warning |
| `profile.group-changed` | warning: a group's front ends changed or it was removed, so what its behaviors apply to changed. A new group is info. |
| `architecture.loosened` | a declaration that lowers a diff rule's level or removes the rule, relaxes a field's `required`, widens its `values` or drops it: warning, and breaking when the rule lowered was breaking |
| `description.changed` | warning: the bodies differ and no other kind says how (a reordered list, say). The digest never changes silently. |
| `finding.appeared` | an error: warning. A gap: info. |
| `<kind>.added`, `coverage.better`, `finding.resolved`, `architecture.changed`, `profile.field-changed`, `profile.section-changed`, and everything else | info |

**Judged by the old side.** Every change is ranked by side `a`, the contract callers and front ends were built against, so a change can't loosen the rule that judges it.

**An architecture's fields** (`ext`) are ranked by `a`'s declared diff rules (§6): `<kind>.field-added`, `-removed` or `-changed` at the declared level. A field no rule in `a` covers is `<kind>.field-unclassified`, at info, and is never dropped.

**Rough records.** A behavior or action that is `rough` in `a` is still being worked out, so all its changes, its own fields, its architecture fields and its coverage, are reported at `info` and never count as worse. One that was firm keeps its levels when it is made rough, and the demotion is a warning. Operations have no status, so this never softens an operation's change: `operation.effect-changed` is always breaking.

Two descriptions of different formats can't be compared.

## 9. The command line

`npx operbe <command> [root]`; the root defaults to the current folder. What it prints and its exit codes are API: tools may run it as a subprocess and read them.

| Exit code | Meaning |
|---|---|
| 0 | no errors (gaps never fail) |
| 1 | the project has errors (`check`, `reconcile`), or a change at the `--fail-on` level (`diff`) |
| 2 | the command couldn't run: an unknown command or option, a file that can't be read, a root with no `operbe.md` (or no such folder), a description file that doesn't check out, or (with `--at`) jj missing or a revision that doesn't name exactly one commit |

`operbe check` prints one line per finding, `file:line: level rule: message` (the line is left out when the problem is something missing), then a summary line such as `0 errors · 18 gaps · behaviors 0/240 firm · actions 0/162 firm`. Firm counts leave retired records out. With `--json` it prints `{"findings": [...], "counts": {...}}`, each finding being `{rule, level, file, line?, record?, field?, message}`. Rule ids are stable: a rule keeps its id, and an id is never reused.

`operbe describe [root]` prints the description (§7) as JCS on one line; `--pretty` indents it for people; `--body` prints exactly the bytes the digest is over, with no newline, so `operbe describe --body | shasum -a 256` gives the digest. It exits 0 whenever it could describe, errors or not: `check` is what fails. `operbe schema` prints the description's JSON Schema.

`operbe diff <a> <b>` compares two sides; each is a description file (`operbe describe`'s output) or a project folder, which it describes. It prints one line per change, `level kind record field: message`, then `2 breaking · 1 warning · 14 info`. `--json` prints `{"from": digest, "to": digest, "changes": [...]}`. A description file is trusted only as far as it checks out: its `format` must be this one, it must have a `findings` list, and its `digest` must be the hash of its `body`, recomputed on load (in TypeScript, `parseDescription`); otherwise diff exits 2 and says why. A `--at` side whose revision has no `operbe.md` (the commit before a project adopted operbe) describes as empty, so everything in the other side is added. `--fail-on breaking` exits 1 when there is a breaking change, `--fail-on warning` when there is a breaking change or a warning; without it, diff exits 0. A side that isn't a description, or two different formats, exits 2.

**`--at <rev>`** (`check`, `describe`, `index`, and `diff`, where each `--at` is one side) reads the project as it was at a jj revision instead of from the folder. It needs jj on PATH and a jj repo (for a git repo: `jj git init --colocate`); the project may be a subfolder of the repo. The revision must name exactly one commit. It never touches the working copy (`--ignore-working-copy`), so it writes no jj operation; so `--at @` is the working copy as jj last snapshotted it, not edits made since (any jj command, `jj st` say, snapshots them). It reads only what jj tracks: an ignored or untracked file in the folder is read by `describe .` and not by `describe --at @`. A file with a conflict at that revision is an error, `operbe/conflict`. The output is exactly what the same command prints for a plain checkout of that commit; the jj ids go beside it: to stderr (`operbe: --at main is commit …, change …`), and in `diff --json` as `at.from` and `at.to`. They never go into the description. For `diff`, `--at` sides read the project at `--root` (default: the current folder). jj missing, not a jj repo, or a revision naming no commit or several: exit 2.

In TypeScript, `import { jjSource } from "operbe/jj"` gives `{source, commit, change, findings}` for a revision. The core (`operbe`) never loads it, so it never needs jj.

`operbe index [root]` prints the behavior index (id, name, status, form), the coverage table (behavior by front end) and, where the project keeps actions, the action index (name, class, status, behaviors, each front end). They are never committed: a project from operbe 0.2 deletes its generated `INDEX.md` and `COVERAGE.md` files.

`operbe new operation|action <name> [root]` and `operbe new behavior "<behavior name>" [root]` write a record from its template into the folder the profile names. A behavior gets the next free `B-` number in this working copy; if a parallel change took the same number, the merge conflicts and the one not yet merged is renumbered (an id isn't published until it lands). It refuses a name that is taken or malformed (exit 2).

`operbe reconcile [root] --kind operation|action [--front-end <name>] [--via <field>] --names <file|->` compares the records with the names the code has. The names are a JSON array of strings or one per line; `-` reads them from standard input. A record answers for the names its `--via` field lists (`chugg.op: room.send`), or else for its own name. Actions need `--front-end`, and only those that apply to that front end and aren't retired take part. Names are compared exactly: `*.archive` is a name, not a pattern.

| Rule | Level | When |
|---|---|---|
| `operbe/reconcile-unlisted` | error | a name in the code that no record answers for |
| `operbe/reconcile-absent` | error | a name a record's `--via` field lists that the code doesn't have |
| `operbe/reconcile-claimed-twice` | error | a name two records list |
| `operbe/reconcile-unbuilt` | gap | a record no name in the code matches |

It prints the same way as `check`, with `--json` too; the summary has no status counts.
