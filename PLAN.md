# Money Tracker: plan

A simple family expense tracker, used from two phones (Android and iPhone).

**Goal:** log an expense on the spot, in a few seconds. Every feature is judged by whether it keeps that fast.

Status: steps 1 to 6 of the build order are done.

## Version 1

0. **Menu:** the first screen, with the app symbol and links to every other screen.
1. **Register:** a switch chooses between an expense and money in. Amount and description. Category and account are suggested from the last similar entry; the date defaults to today.
2. **Summary:** spending by category for the month or year, with income and balance.
3. **History:** search, edit and delete.
4. **Balances:** accounts with their current balance, transfers and corrections.
5. **Settings:** light, dark or automatic theme on each phone; add, rename, merge, reorder and hide categories and accounts.

Budgets come next, then investments. Everything else is in [IDEAS.md](IDEAS.md).

## Rules

- Nothing is added automatically. Every movement is entered or confirmed by a person.
- Each movement is an expense, income, transfer or adjustment.
- Months are calendar months. A movement counts in the month of its date, so a salary paid at the end of a month belongs to that month.
- Month balance = income - spending, using only what has actually happened. It is normally negative until salaries arrive at the end of the month.
- Transfers are not spending. This includes cash withdrawals (the default transfer) and money moved to savings or investments.
- Balances are calculated from a starting balance plus movements. If one drifts, enter the real balance and the app records an adjustment. Adjustments do not count as spending.
- Refunds, and money friends pay back, reduce spending in the original category. They are entered as money in with an expense category.
- Meal card money is shown separately, because it cannot pay for everything. Its top-up is income paid into the meal card account.
- Cash is one shared pot. Cash handed between family members is not logged.
- Used categories and accounts are hidden, not deleted. Merging moves past movements to the new category.
- Both users see everything. Who added a movement is stored automatically and never asked.

## Architecture

| Part | Choice |
|---|---|
| Backend | Python, FastAPI |
| Database | SQLite, with migrations |
| Frontend | React, TypeScript, Vite, Tailwind; installable web app |
| Hosting | Raspberry Pi, systemd service |
| Remote access | Cloudflare Tunnel |
| Login | Cloudflare Access, allowed emails only |

- The backend listens on localhost only and verifies the Cloudflare Access token, so the tunnel is the only way in.
- New expenses are saved on the phone first and synced when there is a connection. Each gets its ID on the phone, so a retry cannot create a duplicate.
- Amounts are stored as whole cents to avoid rounding errors.
- UI in Portuguese; code, docs and commits in English.

## Main data

- **accounts:** name, type, starting balance and its date, hidden
- **categories:** name, kind (expense or income), group, colour, order, hidden
- **movements:** type, date, amount, description, category, account, destination account (transfers), added by

## Public repo, private data

| Where | What | In Git? |
|---|---|---|
| `.env` | App name, hostname, port, Cloudflare Access settings | No |
| `seed.local.toml` | Our starting categories, accounts and balances | No |
| SQLite database | All real data | No |
| Cloudflare | Allowed emails | Not in the project |
| `.env.example`, `seed.example.toml` | Generic examples | Yes |

The seed file is only read once, to fill an empty database. After that, changes are made in the app.

## Build order

1. Skeleton, with login tested early as an installed app on both phones
2. Add expenses, month by category, and history
3. Year view
4. Editing categories
5. Income, transfers, balances and corrections
6. Offline saving and sync
7. Security clean-up, then replace the test data with real balances
