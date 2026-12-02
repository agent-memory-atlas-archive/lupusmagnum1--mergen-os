---
name: stale-deals-audit
description: Finds deals and contacts in the CRM that have gone quiet and suggests the next step for each
mergen-schedule: mon 10:30
mergen-tools: crm_list, promises, reminder_set
---

# Stale deals audit

1. Get the whole pipeline with crm_list.
2. Mark a deal as stale when it has had no update or follow-up date for 14 days or more, or its follow-up date has passed.
3. Check promises (action list) for open promises with the same people.
4. List the stale deals, the largest or the most advanced stage first: who, stage, days quiet, and one suggested next step.
5. For at most three of them, set a reminder with reminder_set for tomorrow at 10:00.
6. End with the number of active, stale and overdue deals.
Do not change stages, close deals or contact anyone.
