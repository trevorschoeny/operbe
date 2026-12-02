# In tandem

*Part of operbe. This guide covers how operations, behaviors and actions are worked out together. It is the place to start for a new feature, and it points to `operations.md`, `behaviors.md`, `actions.md` and `formats.md` as you need them.*

## Why together

The lists find each other's gaps, so they are never written one after the other.

- A behavior often reveals an operation that doesn't exist yet.
- The operation list stops two behaviors, or two front ends, from doing the same thing in two different ways.
- An operation that no action calls, and that no surface offers among its Operations, is probably not needed.
- A behavior that needs the server to do something no operation does can't be built yet.
- A behavior a person can ask for, with no action it describes, can't be asked for yet.

Keep the two relationships apart while you work: behaviors describe front ends (their actions and their screens), and actions call operations. A behavior never leads to an operation; the actions it describes call them.

## The loop for one feature

1. The designer says what they want, as rough behaviors. These can be as specific or as loose as the designer likes.
2. Split each one by the question "would this make sense with no screen?" What holds on every front end goes in a behavior that applies to `all`, worded without the screen. Layout, motion and gestures go in one that applies to the project's screen group (`behaviors.md`, section 6).
3. For each behavior, ask what a person asks for in it. Each such thing is an action: look for it in the action list first, and add it by the checklist in `actions.md` if it is missing. Name the behavior in the action's `behaviors`. If nobody can ask for anything in it (a placement, a look, a gesture), mark it `actions: none` and say why.
4. For each action, ask whether anything crosses the membrane. If nothing does, it calls no operation. If something does, say each thing that crosses in a sentence, and look for it in the operation list first. If something close is there, ask whether the difference is real, using the split and merge tests in `operations.md`.
5. For anything still missing, add an operation by the checklist in `operations.md`. Size it for what it means, which is rarely the same as what this one action needs. Then ask what an outside builder using the Operations set would call it. If the answer is awkward, the operation is shaped too much like one front end.
6. Write the behavior's examples. Include what the person is told when an operation refuses, fails or takes a while. A missing fact on an operation usually shows up here. In the behavior's `operations`, name the operations whose outcome it describes.
7. Build the operations, then the actions on each front end.
8. Record coverage for each front end and run the check. It reports each front end a behavior applies to that has no action described by it.
9. A behavior becomes firm once one real front end has built it and it read the same to everyone.

Working a feature through often turns up something the designer didn't mention, such as a way to take an action back. Ask the designer. Don't add it quietly, and don't leave it out quietly.

## Signs something is off

| Sign | Likely cause |
|---|---|
| A behavior's statement describes what the system permits | That part is an operation's precondition |
| A behavior that applies to `all` talks about rows, taps or positions | The screen part is a behavior of its own for the screen group |
| An operation is named after a screen or a button | It was shaped for one front end |
| Two actions call two nearly identical operations | They are one operation, or there is a real difference nobody has named |
| An action calls three operations in a row to do one thing, and a half-done result is nonsense | They are one operation |
| The MCP server can do something the phone can't, or the reverse | Fine if a behavior's `applies-to` says so; otherwise an action or a behavior is missing |
| Nobody can check a behavior on a real front end | It is too vague and stays rough |
| Every change in the project is a named change | Some are plain data and should be generic |
| An action is named after a button or a gesture | It is a control; name what a person would ask for |
| An action classed show lists a change | It acts; it is a do, or two actions |

## A worked example

The files are in `example/`. The project is a small conversations app with a phone app, a desktop app and an MCP server through which a person's assistant works for them. The profile names the three front ends, and names the two with a screen as the group `screens`.

The designer wants three things:

- Archiving a conversation gets it out of the way, with a chance to change your mind.
- On the phone, swiping a row left archives it.
- An archived conversation looks dimmed wherever it appears.

Archiving first. It makes sense with no screen (an assistant can archive for you), so B-0001, "Archive a conversation", applies to `all`, and is worded without rows or buttons. A person asks for it, so it describes an action, `archive-conversation`, a `do`. Because archiving can be taken back, it also describes a second `do`, `unarchive-conversation`; without it an assistant that archived the wrong thing couldn't undo it.

Each action calls an operation. Something crosses the membrane, because the conversation becomes archived for everyone who has it. This is more than setting a field: it is a restricted change of state that other people notice, so it is a named change, `archive-conversation`. Taking it back is a second operation, `unarchive-conversation`, because someone would do that alone. B-0001 names both in its `operations`, as the outcomes it describes.

On the phone and the desktop, Undo is a button for five seconds. Over MCP there is no button: the result names `unarchive-conversation`. That is the same rule in another form, so it goes under B-0001's *Differs on*.

Swipe to archive is about a gesture, which makes no sense with no screen. It is its own behavior, B-0002, with `applies-to: [phone]`. A swipe is a way of running `archive-conversation`, not an action of its own, so B-0002 says `actions: none`.

Dimmed when archived is about appearance, so B-0003 applies to `screens` and says `actions: none`.

Writing the examples for B-0001 ("it appears in the archive") shows that a person must be able to ask for the archived conversations. Going between the two lists is a `show`, `show-conversations`, with which list as its input. It needed a behavior to describe it, and none said the two lists exist, so the designer added B-0005. The action calls a query, `list-conversations`.

The app also lets people retitle a conversation. That is plain data with no side effect, so the operation is a generic change, `set-conversation-title`. On the phone, opening a title for editing with a suggested title already in it is a `prepare`, `start-retitle`: the person still saves. That showed B-0004 had never said a title could be suggested, so the designer added it. The action is on the phone only for now, so the check reports B-0004 as a gap on the desktop and over MCP until they have an action it describes.

The result is four operations, five behaviors and four actions, on three front ends. The project's server also offers its Operations to outside builders on its API, so the profile says `operations-offered-on: [api]`. The API offers no Actions, so it is not a front end.
