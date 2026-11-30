---
architecture: chugg
format: 1
---

What operbe checks of Chugg's own fields on the Spec's records. Each field's meaning is in
`chugg/operations.md` and `chugg/behaviors.md`; this file only says where a field goes, when it is
required and which values it takes. Read by operbe (formats.md, "Architecture declarations").

## Fields

| field | on | required | values |
|---|---|---|---|
| chugg.op | operation | no | |
| chugg.blocks | operation | yes | |
| chugg.tells | operation | when class is [change, signal] | |
| chugg.rooms | operation | yes | |
| chugg.expands-to | operation | when named-because is [side-effect, different-right, together, restricted-state, intent] | |
| chugg.offline | operation | when class is change | [always merges, safe to apply and confirm later, needs the server to decide] |
| chugg.done-at | operation | when class is change | [tentative, saved, final] |
| chugg.approve | operation | when class is change | [yes, no] |
| chugg.kind | behavior | yes | [view, act, draft] |
| chugg.ribbon | behavior | when chugg.kind is act | |

## Diff rules

| field | change | level |
|---|---|---|
| chugg.op | changed | warning |
| chugg.op | removed | warning |
| chugg.approve | changed | breaking |
| chugg.offline | changed | warning |
