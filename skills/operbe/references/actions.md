# Actions

*Part of operbe. This guide covers actions: what an action is, its three classes, what each declares, who asks for one, how behaviors describe them, and the two sets a surface such as an API or an MCP server offers. Record formats are in `formats.md`.*

## Contents
- 1. What an action is
- 2. Not a behavior, not an operation
- 3. Three classes: show, prepare, do
- 4. One list, every caller
- 5. What every action declares
- 6. Results
- 7. Rules that hold everywhere
- 8. How big
- 9. Behaviors describe actions
- 10. Actions and Operations: the two sets a surface offers
- 11. Reaching a screen from outside
- 12. What to guard against
- 13. Checklist for adding an action
- 14. What each project decides
- Where this comes from

Two words used throughout. A **front end** is anything that acts for a person: a native app, the web app, a command line, an MCP server, an API's Actions. A **screen** is one running copy of a front end that has one, in front of one person.

## 1. What an action is

An action is one named thing a front end does for a person: show the archive, open a conversation, start a draft, archive a conversation, send a reply. It has a name, stated inputs, and a result. It is code, and it lives in the front end.

Actions are the layer inside every front end that turns what was asked for into operations. A tap, a palette entry, a shortcut, a command typed at a prompt and a tool an assistant calls all reach the same action, and the action calls the operations. A front end never calls an operation except through an action.

The test: is this something a person can ask the front end to do, by a control or any other way? If so, it is an action.

An operation is asked of the server. An action is asked of a front end, and the front end runs it. The server runs none.

## 2. Not a behavior, not an operation

A **behavior** says, in words for a designer, what must hold for the person. It may be rough, and its wording may change freely. An **action** is a contract with a name and inputs that callers depend on. Behaviors describe actions; they are separate records for four reasons:

- Some behaviors describe no action. "Archived rows are dimmed" is a rule about a screen.
- The counts differ. One behavior may describe several actions, and one action may be described by several behaviors.
- They change at different speeds. Rewording a behavior breaks nobody. Changing an action's inputs breaks its callers.
- They answer different questions: "what must be true for the person?" and "what can I ask this front end to do, with what, and what comes back?"

Every action **must** name at least one behavior that describes it. An action no behavior describes is the front end doing something the designer never decided. For plain moving around (open this, go back), the behavior is usually a general one, such as "Anything shown in a list can be opened". If no such behavior exists, write it first.

An action is not an operation. It never crosses the membrane by itself. When it needs the server, it calls operations exactly as it would for a person at the control.

## 3. Three classes: show, prepare, do

Every action is exactly one of these.

| Class | What it does | Example |
|---|---|---|
| **show** | Changes nothing but what this person is shown, or handed back | Show the archive; open a conversation |
| **prepare** | Sets something up and leaves it for the person to commit or drop | Open the title for editing with some text in it; bring up the review for a delete |
| **do** | Commits something: other people see it or are bound by it, or the person can't take it back by looking elsewhere | Archive the conversation; send the reply; clear what this device has kept |

The class is the line a person cares about: it showed me something, it set something up for me, or it acted.

- A `show` **must not** call any operation except queries, unless the project decided otherwise for it (below) and its record says why in `show-because`.
- A `prepare` **must not** leave anything other people can see or are bound by. Saving a draft that only the person can see is allowed.
- A `do` **must** list the operations it calls, at least one of them a change or a signal. A `do` that commits something on the device alone lists none and says `local: yes`.

Three cases come up often.

- **A view that also sends something.** If opening a conversation marks it read and the other person sees that, the action calls a change, so it is a `do`. A project may decide that such a change is a consequence the person has already agreed to (a setting), record that decision, and class the action `show`. It still lists the operation, and the record says why in `show-because`.
- **An act with a review.** An action that only brings up the review is a `prepare` and lists no operations. Committing is a separate `do`. Asked for by anything other than the person, that `do` stops at the review (rule 2).
- **Taking it back.** If a `do` can be taken back, there **should** be an action that takes it back. Otherwise a caller that archives by mistake can't undo it.

**When a caller asks first.** A caller that acts for a person, such as an assistant, **should** not ask before a `show` or a `prepare`, and **must** have the person's ask before a `do`. A clear request from the person for this act on these inputs is the ask. The caller **should** ask again when an operation the action calls destroys something, changes who may do what, or can't be taken back. Those facts are already on the operation.

## 4. One list, every caller

A project has one list of actions. Every way of asking a front end to do something reaches it:

- **The front end's own controls**: buttons, gestures, menus.
- **The command palette and shortcuts.** A shortcut is a key bound to an action.
- **The commands of a command line.** A command is an action, with its inputs as arguments.
- **The tools of an MCP server**, and the Actions of an API (section 10).
- **An assistant acting for the person**, built into a front end or reaching a screen from outside (section 11).

A front end's controls, palette and shortcuts **must** run on the same definitions that its outside callers reach. A list kept beside the app for outside callers only will drift from it, which is what happened to scripting dictionaries kept by hand.

The record is the place the project agrees on an action. A project that defines its actions in code **may** generate the records from the code, or check one against the other. Either way the two **must** agree, and the code is what runs.

Where an action is offered (which menu, which group, whether the palette lists it) is each front end's business and is not in the record.

## 5. What every action declares

| Fact | Meaning |
|---|---|
| Name | A verb, then the thing: `open-conversation`. The name is the action's identity and never changes. |
| Class | `show`, `prepare` or `do`. |
| Status | `rough`, `firm` or `retired`, as for a behavior. |
| Behaviors | The behaviors that describe it. At least one. |
| Operations | The operations it calls. |
| Available when | The condition under which it can run. `always` if there is none. |
| Applies to | The front ends that have it. |
| Sentence | One sentence, inputs in `{braces}`. |
| Inputs | One line for each input: what it is, how a caller names it, and whether it is needed. |
| Result | What the caller is told afterwards (section 6). |

**Inputs are stated.** An action never takes an input from the selection without naming it. When a person runs an action from a control, the front end fills the named input from what is selected. When anything else asks for it, the caller names the thing. Unnamed inputs are what made recorded macros impossible to replay.

**Availability is said twice.** The record declares the condition, so a caller can read it without a screen. A front end also reports, live, which actions can run now and, for one that can't, why. `available-when` restates, for a caller, the *Appears when* and *Usable when* of the behaviors that describe it. Where they differ, the behavior is right and the action is wrong. A condition written as words or data **should** be preferred to code that answers "can I run?", because another front end and an assistant can read it.

## 6. Results

A call never finishes in silence. Every call finishes with exactly one of these.

| Result | Meaning |
|---|---|
| **done** | It happened. Says where the person is now. A `show` also hands back what it showed, as far as the caller may see it. |
| **refused** | Nothing changed. Says why. |
| **waiting for the person** | The front end is asking the person something: a review, a confirmation, a choice. Says what. |
| **started** | It was accepted and hasn't finished: it is queued while offline, or it takes a while. Says how the caller will learn the end. |
| **unknown** | The front end went away or the call timed out after it may have sent something. |

What happens later is reported the same way, on the caller's next turn or as an event the project defines: the person confirmed or cancelled, the queued change went through, the server refused and the front end put things back.

After **unknown**, a caller **must not** simply ask again. It asks the server what is true (a query), and looks at whether the operations are safe to repeat. That fact is on each operation.

A front end that shows a change before the server has agreed reports **started**, not done, until the server agrees.

## 7. Rules that hold everywhere

1. **The same as by hand.** Running an action leaves the front end, and the server, as if the person had done it with the control. The same checks run, the same reviews appear, the same operations are called.
2. **A review is never skipped.** If doing it by hand shows a review or a confirmation, the action stops there and its result is "waiting for the person". Nothing a caller passes can answer for the person.
3. **Who asked is carried.** When an action calls operations, the server learns who asked: the person, or an assistant for them. Otherwise the record would say the person did something an assistant chose.
4. **Nothing outside the list.** A caller does nothing through a front end except by an action. The method has no "press whatever is at this position".
5. **An action never widens rights.** It can do what the person it acts for can do, and no more.
6. **The person can see it.** When something other than the person runs an action on their screen, the screen shows that it happened and what asked.

## 8. How big

Size an action for what a person would ask for.

- Too small: `click-archive-button`. That is a control, and it means nothing on a front end that archives by swiping, or that has no screen.
- Too big: `clean-up-inbox`. That is a task, and belongs to whoever is calling.
- Right: `archive-conversation`, with the conversation as its input.

Two tests. **The same on every front end:** if the action only makes sense on one front end's layout, it is named after a control. **One result:** if it can half happen, it is two actions.

A filter or a choice among a few is usually an input, not an action of its own: `show-conversations {which: active or archived}`. Moving around is usually one action for each kind of place, with the place as the input. Where a front end's places have addresses (URLs, deep links), a `show` and the address for the same place **should** agree.

A gesture is a way of running an action. Swiping to archive runs `archive-conversation`; it gets no action of its own.

## 9. Behaviors describe actions

An action names the behaviors that describe it, in `behaviors`. From the other side, every behavior that a person can ask for, a `show` included, describes at least one action, or it says `actions: none`. That covers the behaviors with nothing to ask for (a placement, a look, a gesture) and the ones the designer chose not to offer to callers; a comment on the line says which.

Nothing is inferred. Whether a behavior describes an action, and which front ends an action and a behavior apply to, are only ever what the records say.

- An action applies to a front end only where a behavior that describes it does. An action that applies more widely than every behavior that describes it is an error: the front end would be doing something no behavior there describes.
- Each front end a behavior applies to has an action described by it on that front end, or the check reports a gap for that front end. Adding a front end later shows a gap for each behavior until its actions are built and recorded there.
- Each front end's coverage file has a line for each action it has built, with the same values as for a behavior: `honours`, `differs`, `limited`, `not-here`. An action applies to every front end unless its record says otherwise in `applies-to`.

The check reports as gaps: a firm action a front end hasn't built, an action a front end has built while a behavior that describes it has no line there, and a behavior with no action on a front end it applies to.

An action is retired the way a behavior is: its status becomes `retired` and it says what replaced it. Renaming is retiring one and adding another.

A project that keeps no actions at all leaves the `actions` line out of its profile, and none of this is checked.

## 10. Actions and Operations: the two sets a surface offers

A surface that outsiders reach, such as an API or an MCP server, may offer two sets. They are for different things, and they are named the same way everywhere.

| Set | Say it as | Path | What it is |
|---|---|---|---|
| **Actions** | Use Actions to act for a person. | `…/actions/<name>` | The project's actions, under the same names as their records. A surface that offers them is a front end with no screen. |
| **Operations** | Use Operations to build your own front end. | `…/operations/<name>` | The project's operations, granular, each with its facts stated (`needs`, `safe-to-repeat`, `taken-back-by`, `risk`). |

- **A surface that offers Actions is a front end.** The profile names it in `front-ends`, behaviors describe its actions, and it keeps a coverage file like any other front end. Its actions run the same rules as on a screen: a review is never skipped (the result is "waiting for the person"), and who asked is carried.
- **An MCP server offers Actions by default.** An assistant over MCP is acting for a person.
- **Operations are offered on purpose.** The profile's `operations-offered-on` names each surface that offers them. Each operation still checks its `needs` on every call, so the set is never a back door: it reaches nothing a person couldn't do themselves.
- **Plumbing is outside both.** Server-to-server traffic with no person behind it, such as webhooks and sync, is neither set.

A protection that must hold against every caller belongs on the operation. Rule 2 guards the Actions path only. If deleting for good must always have the person's fresh agreement, the operation has to require proof of it, or a caller with Operations could go around the review.

## 11. Reaching a screen from outside

Sometimes an assistant should work the person's own screen, so they see it happen, reviews appear there and Undo is offered there. The rules are that a screen runs its own actions, that only the person or their assistant may ask, and that the caller always gets a result. How a call reaches a screen is the project's choice. Three ways that work:

**Built in.** The front end sends the assistant the actions that can run now with each request. The assistant answers with the ones to run. The front end runs them and reports each result on the next turn.

**Through the server.** The server passes an action call to one of the person's screens. Passing a call to a screen crosses the membrane, so it is an operation like any other: the project keeps a query that lists the person's screens and an operation that passes a call to one.

- The actions offered are the whole list the person may use. They don't change with what is on screen.
- The screen list gives, for each screen, a **screen handle**, which front end it is, where it is, which actions can run there now, and the form of each.
- Every action passed this way takes a screen handle.
- With several screens, the caller **should** use the one the person is using now, and ask if that is unclear.
- With no screen, the caller may ask the person to open one, or use the surface's own Actions.
- A connection to a screen is temporary. Nothing is lost when it ends; the caller lists the screens again.
- The server knows who is asking because it passed the call along, so it, and not the screen, says who asked (rule 3).

**From the page.** Where a browser lets a page offer tools to the browser's own assistant, a web front end can offer its list that way.

A server that passes calls along **must** first check that the caller is the person whose screen it is, or acts with a grant from that person that the server can check.

## 12. What to guard against

- **Text that addresses the assistant.** Content is not instruction. The classes limit the harm: the worst a tricked caller does through a `show` is change what is shown.
- **A class that lies.** The check compares each action's class with the operations it lists. A `show` that lists a change is an error, unless its `show-because` says why.
- **The front end changing between asking and running.** The front end checks again when the call arrives, and refuses with the reason if the action can no longer run.
- **A crowded palette.** Not every action belongs in a palette. Leave out one that needs an input the palette can neither ask for nor take from the selection.
- **Drift.** An action that names a retired behavior is an error. An action built against an older form of its record is a gap.

## 13. Checklist for adding an action

1. Which behavior describes it? If none, raise it with the designer first.
2. Is there already an action for this that could take it as an input?
3. Is it named for what a person would ask, not for a control or a gesture?
4. Which class is it? If `do`, which operations does it call, or is it local?
5. What are its inputs, each named, with how a caller names the thing?
6. When can it run, in the behavior's own words?
7. What does it report for each result that can happen?
8. Does doing it by hand show a review or a confirmation? Then it stops there, and bringing up the review may be a `prepare` of its own.
9. If it can be taken back, which action takes it back?
10. Which front ends have it? No more than the behaviors that describe it apply to.

## 14. What each project decides

Whether to keep actions at all. Who settles a new action or a change to one. Which callers exist, which surfaces offer Actions and which offer Operations, and which of the ways in section 11 it supports. How availability conditions are written. How an assistant is told to ask before a `do`. How a grant to an assistant is given and checked. How a screen shows that something else is working it. How later outcomes reach a caller. Whether its palette lists every action.

## Where this comes from

Editors and creative tools that keep one command registry for menus, shortcuts and scripts. Operating systems that let an app declare actions for the system's assistant. Protocols in which a front end sends its own tools to an assistant and runs them itself. The tool shape of the Model Context Protocol, which an action's record can be turned into: a name, a description, inputs, a result. The three classes, the link to a design record, one list across every front end, the two sets, and the screen handle are operbe's own.
