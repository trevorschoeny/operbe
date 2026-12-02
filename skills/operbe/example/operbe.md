---
operbe: 1
operations: operations
behaviors: behaviors
actions: actions
front-ends: [phone, desktop, mcp]
screens: [phone, desktop]
operations-offered-on: [api]
---

## Decisions
- Front ends: a phone app, a desktop app, and an MCP server through which a person's assistant works for them. The phone app is built first.
- `screens` names the front ends with a screen.
- The MCP server offers Actions. The server's API offers Operations to outside builders and no Actions, so it is not a front end.
- Renaming in place is on the phone only for now, so `start-retitle` applies to the phone.

## Known deviations
