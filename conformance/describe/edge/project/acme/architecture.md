---
architecture: acme
format: 1
---

## Fields

| field | on | required | values |
|---|---|---|---|
| acme.route | operation | when class is [change, signal] | |
| acme.door.gate | operation | no | [a, b, c] |

## Diff rules

| field | change | level |
|---|---|---|
| acme.route | removed | breaking |
| acme.door.gate | changed | warning |
