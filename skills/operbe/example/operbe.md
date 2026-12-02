---
operbe: 1
operations: operations
behaviors: behaviors
actions: actions
front-ends: [phone, desktop, mcp]
groups:
  screens: [phone, desktop]
operations-offered-on: [api]
---

## Decisions
- Front ends: a phone app, a desktop app, and an MCP server through which a person's assistant works for them. The phone app is built first.
- `screens` groups the front ends with a screen.
- The MCP server offers Actions. The server's API offers Operations to outside builders and no Actions, so it is not a front end.
- Renaming in place is on the phone only for now, so `start-retitle` applies to the phone.
- B-0004 is described only by `start-retitle`, on the phone, so the check reports it as a gap on the desktop and over MCP. That is on purpose: the example shows the gap. Don't fix it by widening `start-retitle`.

## Known deviations
