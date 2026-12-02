# Behaviors

*Part of operbe, the operations and behaviors method. This guide covers how to think about behaviors and how to write them down. It doesn't say what a designer should decide, or how a front end is built.*

## Contents
1. What a behavior is
2. Behaviors are every front end's contract
3. Not an operation, not an action
4. What is fixed and what is free
5. One behavior, one decision
6. Writing for every front end
7. The record
8. Writing it so two builders read it the same
9. Coverage
10. Keeping the list true
11. Checklist for adding a behavior
12. What each project decides

## 1. What a behavior is

A **behavior** is anything the designer wants to hold true on the front ends.

It can be a flow ("archiving a conversation puts it out of the way, and it can be brought back"). It can be a placement ("you always reach your profile through a bubble at the bottom right"). It can be a gesture, a motion, a piece of wording, or a rule that holds in many places ("destructive choices are always marked as such"). If the designer wants it to be so everywhere it applies, it is a behavior.

Behaviors are documentation. They are never code, and nothing reads them at runtime. The **behavior list** is the source of truth for every front end: each is built from it and checked against it. Nothing keeps a front end in line automatically, so builders, human or agent, go back to the list and check their work.

A behavior describes. It describes a front end's actions (what archiving does, what it reports) and its screens (where the bubble sits). It is never a step that leads to something: it doesn't call operations or run actions. Actions call operations, and behaviors say what must hold when they do.

## 2. Behaviors are every front end's contract

A **front end** is anything that acts for a person: a native app, the web app, a command line a person types into, an assistant working over MCP, an API's Actions. The project's profile names each one, and every one of them is built from the behavior list.

That is what behaviors are for. Front ends are built separately, often in different code: an iPhone app, a web app, an MCP server. Each is free in how it is built, and the behaviors are what keeps them at parity. "Archiving takes it out of the active conversations, and it can be brought back" holds for a tap on the phone, a command typed at a prompt and a tool an assistant calls.

The list matters most when a product has several front ends. It is still useful with one, because it is what the designer hands the builder and what the builder is checked against.

## 3. Not an operation, not an action

| | Behavior | Action | Operation |
|---|---|---|---|
| Says | what must hold for the person | what a front end does when asked | what the server can do |
| Owned by | design | the front end's builders | the server's builders |
| Is | documentation | code in a front end | code at the server |

A behavior describes actions and screens; an action calls operations. Level of detail has nothing to do with which is which: a behavior can be as specific as a corner of the screen.

Many behaviors describe no operation at all, such as how Back works or how one screen gives way to another. And where an operation is involved, the two still say different things. "You can't archive without the right" is the operation's business. What the person is told when that happens is a behavior.

## 4. What is fixed and what is free

Whatever the designer states is fixed. Whatever the designer leaves unstated is free.

Nothing is off limits for a behavior to mention. If the designer cares where something sits, the behavior says so. If they don't care, the behavior is silent on it and each builder decides.

The more a behavior fixes, the fewer front ends can honour it. A corner bubble may not exist on a watch, and has no meaning to an assistant. That trade is the designer's to make, and the record says which front ends the behavior applies to.

## 5. One behavior, one decision

A behavior is one thing the designer decided, small enough to be right or wrong by itself. Four questions help:

- Could a builder get this right while getting the neighbouring thing wrong? Then they are two behaviors.
- Would the designer ever change this without changing that? Then they are two behaviors.
- Would this make sense with no screen? If part of it would and part wouldn't, they are two behaviors (section 6).
- Is it a yes-or-no question whether a given front end honours it? If not, it is too vague or too big.

There is no fixed size beyond that. A behavior can be a single sentence about a colour, or a flow of several steps.

Some things are not behaviors:

- what the system permits or does (those are operations);
- how a front end is built (frameworks, components, code);
- why the designer decided it (keep reasons elsewhere, because the list is reference).

## 6. Writing for every front end

A behavior that applies to `all` is worded so that it holds with no screen. Say what happens for the person ("it leaves the active conversations, and can be brought back"), not what they see or touch ("the row slides away").

Layout, motion and gestures go in a behavior of their own that applies only to the front ends with a screen. A project names that set once in its profile's `groups`, for example `screens: [phone, desktop, web]`, and such a behavior says `applies-to: screens`.

The split test: **would this make sense with no screen?** "Archived conversations are marked as archived wherever they appear" would; an assistant should say so too. "Archived rows are dimmed" wouldn't; it is a `screens` behavior.

`Differs on` is for the same rule taking another form on a given front end: Undo is a button for five seconds on the phone, and on MCP it is the result naming the action that takes it back. It is not for a rule that holds on one front end only; that is `applies-to`.

## 7. The record

Each behavior is one file, named by its id. Here is a whole record:

```
---
id: B-0031
name: Profile bubble
status: firm
form: 1
applies-to: screens
operations: []
replaced-by:
actions: none                 # a placement; there is nothing to ask for
---

## Statement
The person's own profile is always reached through a round bubble showing their picture, fixed at the bottom right of the screen. It is present on every screen and never covered by other content.

## Examples
- **Usual.** On any screen, the bubble is at the bottom right; choosing it opens my profile.
- **Scrolling.** When I scroll a long list, the bubble stays where it is.
- **Keyboard up.** When the on-screen keyboard is showing, the bubble sits above it, still at the right.
- **Signed out.** When nobody is signed in, there is no bubble.

## Changes
- form 1: first version.
```

The header identifies the behavior and says where it stands:

- The id is permanent and separate from the name, so a rename costs nothing. Cite the id in code, tickets and tests.
- The status is `rough` while the behavior is still being worked out, `firm` once at least one real front end has built it and it reads the same to everyone, and `retired` when it is no longer wanted.
- The form is a number that goes up when the meaning changes. Fixing the wording doesn't raise it.
- `applies-to` is `all`, a group the profile names (`screens`), or a list of front ends and groups.
- `operations` names the operations whose outcome it describes, if any. It is a reference, not a next step: the actions that this behavior describes are what call them.
- `actions: none` says no action is described by it (section 9 of `actions.md`).

Three sections are required. The Statement is the behavior itself: what must be so, as specific as the designer wants. The Examples are concrete cases a builder can check on a real front end, covering the usual case and the edges. Changes has one line per form.

Five more sections may be used when they fit, always under these names: Flow (numbered steps, for a behavior that is a sequence), Appears when, Usable when, Undo, and Differs on (a front end where the same rule deliberately takes another form). No other sections are allowed.

The exact rules, which `operbe check` checks, are in `formats.md`.

## 8. Writing it so two builders read it the same

Say what must be so. Use must, should and may with their strict meanings, and treat anything unmarked as a must.

Write for a stranger. Someone who has never seen the product should picture the same thing the designer does.

Use one word for one thing, and keep a short word list beside the behavior list.

Be exact where you care and silent where you don't. Vague wording such as "near the bottom" or "quickly" neither fixes anything nor frees anything.

Lean on the examples. People read a one-line statement differently, and the examples are what pin it down. A behavior with no checkable example stays rough.

## 9. Coverage

Each front end keeps a coverage file, with one line for each behavior it has built:

| Value | Meaning |
|---|---|
| honours | Built, and matches the form named on the line. |
| differs | Built, but not as written. The line says how. This is temporary: either the front end or the record is wrong. |
| limited | Honours part of it. The line says which part. |
| not-here | Deliberately absent. The line says why and who decided. |

A behavior with no line on a front end hasn't been built there yet. A rough behavior may already have coverage lines; a front end building it is how it becomes firm. A front end with no coverage file, or an empty one, has built nothing yet, and the check says so.

Coverage is checked in both directions. Forward: has every front end built every firm behavior that applies to it? Backward: does any front end do something the designer cares about that isn't on the list? If so, it either becomes a behavior or comes out of the front end.

## 10. Keeping the list true

A written list drifts unless people check it on purpose. These practices help, and each project decides how strictly to apply them.

- Keep records small and uniform. People keep current what is short, regular and used every day.
- Let the list show only what is true now. How it got there is history, and belongs somewhere else.
- Treat the list as a gate. A front end change that alters a behavior isn't finished until the record and that front end's coverage line are updated.
- When a front end differs from a record, decide which one is wrong and fix it.
- Let `operbe check` check the form of the records (required fields, allowed values, unique ids, operations that exist), and `operbe index` print the index and the coverage table. People write the statements; never generate a statement from a front end.
- Build from one record at a time, plus the index (`operbe index`). Have someone other than the builder do the check.

## 11. Checklist for adding a behavior

1. Is it something the designer wants to hold true for the person? If it's about what the system permits, it's an operation's precondition.
2. Is it already on the list?
3. Is it one decision? Could it be right while its neighbour is wrong?
4. Would it make sense with no screen? If only part of it would, split it.
5. Write the statement, exact where it matters and silent where it doesn't.
6. Write the examples: the usual case, then the edges.
7. Say which front ends it applies to: `all`, a group, or a list.
8. Name the operations whose outcome it describes, if any. If one is missing, that is a finding for the operation list.
9. Where the project keeps actions: which actions does it describe? If a person can ask for it, an action is described by it (`actions.md`). If nobody can ask for it (a placement, a look, a gesture), write `actions: none` and say why in a comment.
10. Give it the next id, with status `rough` and form 1. `operbe new behavior "<name>"` does both.

## 12. What each project decides

- Which front ends exist, which is built first, and the groups it names.
- How its behaviors are grouped.
- How strict its change process is, and who owns the list.
- Its word list.
