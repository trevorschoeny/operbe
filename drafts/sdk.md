# Draft: the operbe SDK and its hooks (Lead, 2026-11-28, for Trevor)

**Goal.** operbe becomes something code can plug into, not only something people and agents read. A project's lists stay plain files. The SDK reads them, checks them, and lets code bind to them, so the lists and the running code can't quietly drift apart.

**First users.** Chugg's backend (Chugg Graph) and Dev's map. Chugg Spec already keeps 112 operation records, but nothing in Chugg Graph reads them today. The SDK would be that link.

## What stays true

These come from operbe 0.2 and the SDK keeps them:

- **operbe is not an architecture.** The SDK knows operations, behaviors, client actions and coverage. It knows nothing about cells, keepers, servers or transport.
- **The files are the truth.** The SDK reads them and never owns a second copy. Everything works from the files alone, with no AI and no network.
- **Behaviors never run.** Nothing reads the behavior list at runtime. The SDK reads behaviors only for checks and tools (a map, a coverage view), never inside a running app.
- **Operations and client actions are code,** so those two are what code binds to.

## The four parts

Each part only uses the one before it.

1. **Read.** It turns a project's files into one plain model: the profile, operations, behaviors, client actions and coverage, with every cross-reference resolved (a behavior's operations, a client action's behavior, `taken-back-by`).
   - It is a pure function: files in, model out, with problems reported rather than thrown.
   - It reads exactly the formats in `skills/operbe/references/formats.md`. It adds no new fields.
2. **Check.** It takes the model and gives findings. It does what `scripts/check.py` does today, so it could replace it later: both run on the same cases until they agree.
3. **Bind.** Code declares what implements each record, by name.
   - **An operation:** the server registers a handler under the operation's name. At start the SDK confirms every record has exactly one handler and every handler has a record. Then it hands the host the record's facts (class, needs, risk, safe-to-repeat, taken-back-by) so the host can use them: to list MCP tools, to retry only what's safe to repeat, or to offer undo.
   - **A client action:** a UI registers its handler under the client action's name, the same way. The client action's record names the behavior it carries out, chosen from the full behavior list when the record is made (a picker in a tool, a lookup for an agent). The choice is kept only in the record, never repeated in code.
   - **Matching is manual for now (Trevor, 2026-11-28).** The SDK checks only the mechanical part: the behavior exists, isn't retired, and applies to that UI. Whether the code does what the behavior says is checked by a person or an agent. There is no surface language, so behaviors stay the designer's plain words.
   - The SDK never decides anything at runtime. It confirms the match and hands over facts. What the host does with them is the host's choice.
4. **Hooks.** This is where an architecture attaches. An architecture (Dev's word: a pack, for example "operbe on Mycelium") could:
   - add its own record kinds in its own folder, such as cells with a kind (client, logic or keeper) and the doors each one calls;
   - add fields to operbe's records under its own prefix, such as `mycelium.cell: rooms` on an operation, without operbe knowing what they mean;
   - add its own checks, which run with operbe's, for example "every door names operations that exist";
   - read the joined model, which is what a map draws.

   operbe itself ships no architecture. It only promises that the hooks are stable.

## Where the map's cells go

The map you and Dev built (`/Users/trevorschoeny/Chugg Local/Org org_ewsou/AGENTS/agent_et0ta/drive/dev-ux/data.js`) draws:

- cells with a kind and a parent;
- doors with routes and a gate;
- grants on doors;
- health.

None of that is operbe's. It belongs to the first architecture, "operbe on Mycelium", built on the hooks. A door's routes would name operations from the list, so the map could follow a door straight to the records it serves. Health and grants are live state, read from the running system, not from the files.

## How Chugg Graph might use it

- At start, the graph reads Chugg Spec's lists through the SDK and binds its handlers. If the code and the list disagree, it says so, and refuses to start in checks.
- Its MCP tools are listed from the bound operations, instead of from a separate list in `surface/mcp.ts`.
- Chugg's cells and doors are kept in the architecture's own files in the repo, and the map reads them through the hooks.

## Shape of the package

- **TypeScript first,** because Chugg Graph and Dev's prototype are TypeScript. The model is plain data with a written schema, so a Rust or Swift reader could follow later and share the same cases.
- **It lives in this repo,** next to the skill, as `sdk/`. The skill and the SDK are released together, and the version moves to 0.3.
- **Proved on two projects** before it counts, as operbe asks: Chugg (Spec plus Graph), then Health.

## The order of building

1. Read, with cases taken from `skills/operbe/example` and Chugg Spec.
2. Check, matched against `check.py` on the same projects.
3. Bind for operations, plugged into Chugg Graph.
4. Hooks, with "operbe on Mycelium" as the first architecture (cells and doors), and the map reading it.
5. Bind for client actions, when a UI is plugged in.

## Questions for Trevor

1. **Does `check.py` go away** once the SDK's check agrees with it? Lead's suggestion: yes, so there is one checker, but then running the check needs Node instead of Python.
2. **Does an architecture's file live in the project repo** (Lead's suggestion: yes, next to `operbe.md`, declared there), or in Chugg as Dev data?
3. **Is "refuse to start when the code and the list disagree"** right for production too, or only in checks? Lead's suggestion: checks and stage refuse, main warns, so a stale list never takes Chugg down.
