# Behaviors

| id | name | status | form |
|---|---|---|---|
| B-0001 | Archive a conversation | firm | 1 |
| B-0002 | Swipe to archive | firm | 1 |
| B-0003 | Archived looks dimmed | rough | 1 |
| B-0004 | Rename a conversation | rough | 1 |
| B-0005 | The two lists | rough | 1 |

# Coverage

Blank = not yet built. n/a = doesn't apply to that front end.

| id | name | phone | desktop | mcp |
|---|---|---|---|---|
| B-0001 | Archive a conversation | honours | differs | honours |
| B-0002 | Swipe to archive | honours | n/a | n/a |
| B-0003 | Archived looks dimmed |  |  | n/a |
| B-0004 | Rename a conversation | honours |  |  |
| B-0005 | The two lists | honours | honours | honours |

# Actions

Blank = not yet built. n/a = doesn't apply to that front end.

| name | class | status | behaviors | phone | desktop | mcp |
|---|---|---|---|---|---|---|
| archive-conversation | do | firm | B-0001 | honours | honours | honours |
| show-conversations | show | firm | B-0005 | honours | honours | honours |
| start-retitle | prepare | firm | B-0004 | honours | n/a | n/a |
| unarchive-conversation | do | firm | B-0001 | honours |  | honours |
