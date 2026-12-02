---
name: monthly-invoice-pack
description: Collects this month's invoice files into one pack for your accountant, ready after a single approval
mergen-schedule: day 2 10:00
mergen-tools: life_tracker, ledger_summary
---

# Monthly invoice pack

1. Run life_tracker with action invoices for the current month (or the month the user names). It finds the month's invoice files and prepares one pack plan that waits for the user's single approval.
2. Get the month's income and spending with ledger_summary.
3. List the invoices found: file name, date and amount when known. Mark missing months or gaps in numbering.
4. Compare the invoice total with the spending in ledger_summary and point out a large difference.
5. Tell the user the pack is waiting in Approvals; it is only created after they approve it.
Do not send the pack to anyone and do not move or delete files.
