---
name: operbe
description: The operations and behaviors method (operbe) for projects with a server and front ends (native apps, web, a command line, an MCP server, an API). Use when a project has an operbe.md file or the user asks to use operbe. Covers adding, sizing or reviewing an operation (a server call or API endpoint, anything that crosses the server membrane), writing or changing a behavior (anything the designer wants to hold true on the front ends), adding an action (something a front end does for a person, asked for by a control, a palette, a shortcut, a command, an MCP tool or an assistant), building or checking a front end against the behavior list and its coverage, offering Actions and Operations from an API or MCP server, and adopting operbe in a project.
compatibility: The operbe command needs Node.js 22 or later (npx operbe). --at also needs jj.
metadata:
  version: "1"
---

# operbe

operbe has each project keep three lists, for the front ends it names.

A **front end** is anything that acts for a person: a native app, the web app, a command line a person types into, an assistant working over MCP, an API's Actions. The project's profile names each one in `front-ends`, and may name groups of them in `groups` (such as `screens`, the ones with a screen).

**Operations** are everything that crosses the server membrane. There is one set, defined once, and it is code at the server.

**Behaviors** are everything the designer wants to hold true on the front ends. They are the parity contract: front ends built with different code (two native platforms, the web, an MCP server) are all built from the same behaviors and checked against them. Behaviors are documentation.

**Actions** are what a front end does for a person: show a list, archive a conversation, send a reply. Each is classed show, prepare or do. An action is code in the front end. It is the layer that turns what was asked for (by a control, a palette, a shortcut, a command or an assistant) into calls to operations: a front end never calls an operation except through an action.

The one rule: nothing crosses the membrane except an operation, and nothing the designer cares about on a front end is off the behavior list.

operbe covers how these are thought about, written down and checked. It doesn't prescribe architecture, language or tooling. Those belong to the project.

## How the three lists relate

There are two relationships, and they don't form a line.

```
  behaviors ──describe──▶ front ends: their actions and their screens

  actions ────call──────▶ operations      (front end code calling server code)
```

- **Behaviors describe front ends.** A behavior says what must hold in an action or on a screen, on every front end it applies to. A behavior is never a step that leads to something: it doesn't call an operation or run an action, it describes them.
- **Actions call operations.** That is the only way a front end reaches the server.

So a behavior's `operations` names the operations whose outcome it describes; an action's `operations` names the operations it calls; and an action's `behaviors` names the behaviors that describe it.

## An API or MCP server offers two sets

A surface that outsiders reach, such as an API or an MCP server, may offer two sets, under the same names as the records:

- **Actions**: "Use Actions to act for a person." At `…/actions/<name>`. A surface that offers Actions is a front end with no screen: the profile names it, behaviors describe its actions, and it keeps coverage. An MCP server offers Actions by default.
- **Operations**: "Use Operations to build your own front end." At `…/operations/<name>`, granular, with their facts stated. Each still checks its `needs`, so the set is never a back door. The profile's `operations-offered-on` names the surfaces that offer it.

Server-to-server plumbing with no person behind it (webhooks, sync) is outside both sets.

## Start here

Read the project's `operbe.md`. It says where the lists live, which front ends exist, what the project decided, and which rules it doesn't follow yet. If the project has no `operbe.md`, read `references/adopting.md`.

## Which reference to read

| You are about to | Read |
|---|---|
| work out a feature | `references/tandem.md` first; it sends you to the others as you need them |
| add, split, merge or question an operation | `references/operations.md` |
| add or change a behavior, or build or check a front end | `references/behaviors.md` |
| add an action, build a command palette, a command line or an MCP server, or let an assistant work a front end | `references/actions.md` |
| write or edit a record file | `references/formats.md` |
| set operbe up in a project | `references/adopting.md` |

Read what the task needs and leave the rest. `example/` is a small project done this way, and `templates/` has blank copies of every file.

## While you work

- Work from one record at a time, plus the index (`npx operbe index`). Don't load the whole list.
- When you change what a front end does, update the behavior record and that front end's coverage line in the same change.
- If a front end does something the designer would care about and it isn't on the list, stop and raise it. Don't add or remove it yourself.
- Behaviors belong to the designer. Propose a change to a statement; don't rewrite one to match what was built.
- An action does what doing it by hand does and stops at any review or confirmation. It never takes an input from the selection without naming it; a person's selection may fill a named input.
- Don't add an action of class `do` without asking. Propose it.
- If a feature needs something the designer didn't ask for (a way to take an action back, say), ask before adding it.

## The operbe command

Run it from the project root (the folder with `operbe.md`), or give the root as the last argument.

| To | Run |
|---|---|
| see the behavior index, the coverage table and the action index | `npx operbe index` |
| start a new record from its template (a behavior gets the next free id) | `npx operbe new behavior "<name>"`, `npx operbe new operation <name>`, `npx operbe new action <name>` |
| check the records | `npx operbe check` |
| see what changed between two versions, and how much it matters | `npx operbe diff --at main --at @` (jj), or `npx operbe diff <a> <b>` for two folders |
| compare the records with the names the code has | `npx operbe reconcile --kind operation --names <file>` |
| get everything as JSON, for a tool | `npx operbe describe` |

Never write an index or a coverage table into the project: `operbe index` prints them when needed. Exit codes and output are in `references/formats.md`, "The command line".

## Before you finish

Run `npx operbe check` (run it, don't read it) and fix every error it reports.

Lines marked `gap` are information: a behavior or an action some front end hasn't built yet, a front end that differs from a record, or a behavior that describes no action on a front end it applies to. They don't fail the check.
