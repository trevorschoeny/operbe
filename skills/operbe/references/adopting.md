# Adopting operbe

*Part of operbe. This guide covers how a project starts using the method and how it keeps up as the method changes.*

## A new project

1. Copy `templates/operbe.md` to the project's root. Name the front ends: everything that acts for a person, with a screen or without (a command line, an MCP server, an API that offers Actions). If several have a screen, name them as a group too, under `groups` (`screens: [phone, web]`).
2. Create the two folders it names.
3. Work the first feature through the loop in `tandem.md`. Don't try to list everything up front. The lists grow as the features do.
4. Run `npx operbe check`.
5. Make the check part of finishing work: a change isn't done until the check passes.

## A project that already exists

You don't need to stop and document everything.

1. Add `operbe.md` as above.
2. Make new work conform. Every new operation gets a record, and every new or changed piece of a front end gets a behavior.
3. Write old work down when it is next touched. Whoever changes an existing screen or call adds its records then.
4. List what doesn't conform under "Known deviations" in `operbe.md`, for example "`phone` calls two server routes that aren't operations yet". That list may only shrink.
5. Do one sweep for the easy part. Everything that already crosses the membrane is an operation whether or not it is written down, and listing the names is quick.

## Who owns what

The designer owns the behavior list. Anyone may propose a behavior or a change, and the designer decides.

Whoever builds the server owns the operation list. Each front end's builder owns that front end's coverage file.

Where a project keeps actions, the designer settles which behaviors are offered to callers and each action's class, since the class decides when an assistant must ask. Whoever builds the front ends owns names, inputs and results. An agent may propose an action; it doesn't add a `do` by itself.

One person may hold all three roles. They still matter, because they say whose word settles a disagreement.

## Working with agents

- Give a building agent one behavior record and the index. Don't give it the whole list.
- Have a different agent, or a person, check the result against the examples.
- An agent that finds a front end doing something off the list raises it. It doesn't add or remove it.
- Put anything that must hold every time in `operbe check`, an architecture's declaration, or the project's own checks. Instructions are advice, and agents sometimes skip advice.

## Keeping up with the method

`operbe.md` records the version the project follows. The method's changelog (`CHANGELOG.md` in the operbe repository, github.com/trevorschoeny/operbe) says what changed in each version and what a project must do about it.

A rule in the method is experimental until it has worked in two projects. Experimental rules may change without a new major version.

## When the method doesn't fit

Record the deviation in `operbe.md` and carry on. If the same deviation shows up in a second project, the method is probably wrong, and it should be fixed at the source.
