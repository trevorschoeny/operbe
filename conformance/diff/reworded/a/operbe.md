---
operbe: 1
operations: operations
behaviors: behaviors
actions: actions
front-ends: [phone, desktop]
---

## Decisions
- Front ends: a phone app and a desktop app.
- The phone app is built first.
- Actions are kept, for the desktop's command palette and for an assistant built into both apps.
- Renaming in place is on the phone only for now, so `start-retitle` applies to the phone.

## Known deviations
- `undo` (command line) takes back only the last change, in the same record as the change, oldest first.
- `export` (command line) writes CSV only.
- Undo isn't offered on the command line yet.
