---
name: money-leaks-and-returns
description: Finds forgotten subscriptions, ending trials and return or warranty deadlines before they cost money
mergen-schedule: mon 10:00
mergen-tools: life_tracker, reminder_set
---

# Money leaks and returns

1. Run life_tracker with action leaks to find unused subscriptions, ending free trials and price rises.
2. Run life_tracker with action returns to find return deadlines and warranties that end soon.
3. List every item with its amount or deadline, the soonest first. Mark anything due in the next seven days as "act now".
4. For at most three "act now" items, set a reminder with reminder_set one day before the deadline at 10:00.
5. End with the total monthly amount the user could save by cancelling the unused subscriptions.
Never cancel, return or pay anything; only list, remind and suggest.
