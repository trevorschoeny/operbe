---
operbe: 1
operations: operations
behaviors: behaviors
client-actions: client-actions
uis: [phone, desktop]
---

## Decisions
- Front ends: a phone UI, a desktop UI and a command line.
- The phone UI is built first.
- Client actions are kept, for the desktop's command palette and for an assistant built into both UIs.
- Renaming in place is on the phone only for now, so `start-retitle` applies to the phone.

## Known deviations
- `undo` (command line) takes back only the last change, in the same record as the change, oldest first.
- `export` (command line) writes CSV only.
- Undo isn't offered on the command line yet.
