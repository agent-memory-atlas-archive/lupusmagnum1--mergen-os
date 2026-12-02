---
name: deep-focus-start
description: Picks one task, holds back non-urgent notifications and starts a timed focus session
mergen-tools: todo_list, focus_mode, focus_shield_session
---

# Deep focus start

1. If the user did not name a task, read open to-dos with todo_list and suggest the single most important one; wait for a yes.
2. Ask for the length if not given; use 50 minutes by default, at most 120.
3. Turn on focus mode with focus_mode (mode focus, minutes = the length). Non-urgent notifications are held and summarised afterwards.
4. Start the session with focus_shield_session (action start, durationMin = the length, task = the task).
5. Reply with one line: the task, the end time and "say stop focus to end early".
Do not close apps or change other settings.
