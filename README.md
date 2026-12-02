# operbe

operbe is the operations and behaviors method: a software development method for any project with a server and one or more front ends.

Version 1.0.0-rc.2. Everything in it is experimental until it has been proven on two projects.

## What it is

operbe has every project keep three lists, for the front ends it names. A **front end** is anything that acts for a person: a native app, the web app, a command line a person types into, an assistant working over MCP, an API's Actions.

- **Operations** are everything that passes through the server membrane. There is one set, defined once. Operations are code at the server.
- **Behaviors** are everything the designer wants to hold true on the front ends. They are the parity contract: every front end, however it is built, is built from them and checked against them. Behaviors are documentation.
- **Actions** (optional as a list) are what a front end does for a person: show a list, archive a conversation, send a reply. Each is classed show, prepare or do. They are code in the front end, and the only way it reaches the server.

There are two relationships, and they don't form a line: **behaviors describe front ends** (their actions and their screens), and **actions call operations**.

```
   people             agents               outside builders
     │                  │                         │
  ┌──┴────────┐   ┌─────┴──────┐                   │
  │ apps, web,│   │ MCP, an    │                   │
  │ command   │   │ API's      │    front ends     │
  │ line      │   │ Actions    │  ◀── described by │
  └──┬────────┘   └─────┬──────┘      the BEHAVIOR │
     │  actions         │  actions    LIST         │  an API's Operations
     │  call            │  call                    │
 ════╪══════════════════╪══════════════════════════╪════   the membrane
     └────────────── the OPERATION LIST ───────────┘
                           │
                        the server
```

An API or an MCP server offers two sets under the same names as the records: **Actions** ("Use Actions to act for a person"), which make it a front end, and **Operations** ("Use Operations to build your own front end"), granular, each still checking who may call it. An MCP server offers Actions by default.

## The one rule

1. Nothing crosses the membrane except an operation.
2. Nothing the designer cares about on a front end is off the behavior list.

The rest of operbe follows from those two halves.

## What it is not

operbe is not an architecture. It says nothing about languages, frameworks, storage, transport or how the server is built.

It is not a spec either. A project's two lists are its specs, and operbe is how they get made.

It is not a design system. It doesn't say what a designer should decide, only how a decision is written down and checked.

And it generates nothing. No front end is produced from the behavior list, and nothing reads that list at runtime. Actions are code in each front end, and their records say what that code is agreed to do.

## When to use it

Use operbe when a project has a server and at least one front end, and you want every front end, and every agent working on one, to agree on what the system does and what the experience is.

It isn't meant for a script, a library with no server, or a throwaway prototype.

## Install

operbe is packaged as an agent skill.

In Claude Code, install it as a plugin:

```
/plugin marketplace add trevorschoeny/claude-plugins
/plugin install operbe@trevorschoeny-claude-plugins
```

In any other agent that reads skills, copy the `skills/operbe` folder into that agent's skills folder.

The `operbe` command is on npm (Node.js 22 or later). Agents and people use the same one:

```
npx operbe check <your project>      # the records, checked
npx operbe index <your project>      # the behavior index and the coverage table
npx operbe new behavior "Pin a conversation" <your project>
```

`npx operbe describe` gives tools everything as one JSON object, and `npx operbe diff` says what changed between two versions and how much it matters. In TypeScript, `import { read, check, describe, diff, reconcile, folderSource } from "operbe"`.

## What's here

| Part | What it covers | File |
|---|---|---|
| Operations | What an operation is, how big, what it declares | `skills/operbe/references/operations.md` |
| Behaviors | What a behavior is, writing for every front end, coverage | `skills/operbe/references/behaviors.md` |
| Actions | What a front end does for a person, the three classes, the two sets an API or MCP server offers | `skills/operbe/references/actions.md` |
| In tandem | How the lists are worked out together, with an example | `skills/operbe/references/tandem.md` |
| Formats | The exact form of each file | `skills/operbe/references/formats.md` |
| Adopting | Starting a project, or bringing operbe into one | `skills/operbe/references/adopting.md` |
| The command | check, index, new, describe, diff, reconcile, schema | `npx operbe` (`src/`) |
| Description schema and conformance cases | For tools in other languages | `schema/`, `conformance/` |
| Example | A small project done this way | `skills/operbe/example/` |

`skills/operbe/SKILL.md` is the short file an AI agent loads. It points the agent to the reference a task needs.

## Rule strength

Each rule in the references is a must, a should or a may. A must is part of operbe, and a project that breaks one records a deviation. A should is a strong default that a project can depart from with a stated reason. A may is a suggestion. Anything unmarked is a must.

## Changes

See `CHANGELOG.md`.

## What each project decides

A project decides everything operbe doesn't state: the language its operations are defined in, the architecture underneath, which front ends exist, how behaviors are grouped, and how strict the change process is. It records those choices in its `operbe.md` file.

## License

MIT. See `LICENSE`.
