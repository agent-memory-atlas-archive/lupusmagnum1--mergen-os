---
name: crm-follow-ups
description: Lists today's and tomorrow's client follow-ups and open promises, with a reminder for each
mergen-schedule: weekdays 09:00
mergen-tools: crm_list, promises, reminder_set
---

# CRM follow-ups

1. Get the contacts to follow up today or tomorrow with crm_list (due true).
2. Get the open promises with promises (action list): what the user promised and what others promised the user.
3. Merge them into one list per person: who, what is due, since when, and the last stage in the pipeline.
4. Put overdue items first and mark them "late".
5. For at most five items without a reminder, set one with reminder_set at a sensible time today or tomorrow.
6. Suggest one short opening line the user could use for each follow-up.
Do not send any message or change any record.
