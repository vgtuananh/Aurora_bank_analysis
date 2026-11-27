# Dashboard spec

Build the dashboard in `dashboard/`. Every number comes from `dashboard/data/metrics.json`. Never type a figure into the page by hand, and never invent one.

## Technical rules

- Static site: `index.html`, `style.css`, `app.js`. Plain JavaScript, no framework, no build step. It must work when opened from GitHub Pages.
- One page with six views (Summary, Marketing, Customers, Risk, Transactions, Method) switched by a nav bar. Use a URL hash such as `#risk` so views can be linked.
- Map only: D3 7.8.5 and topojson-client 3.0.2 from cdnjs, and `https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json`. Draw all other charts with plain HTML and SVG.
- Light and dark theme through CSS variables and `prefers-color-scheme`.
- Keyboard usable, text contrast at least 4.5:1, every chart has an `aria-label` and a text summary.

## Look

- Neutral surfaces, one ink-blue accent, red only where something is risky (the watchlist cells).
- One accent bar per chart, on the bar that carries the insight. All other bars neutral.
- A double rule under page titles and under headline figures, like a ledger total line.
- Sentence case, no gradients, no emoji, tabular numbers, no shadows.
- Each chart has a short insight beside it (one or two sentences, each containing a number from the data). A chart with no insight is removed.
- Where a value is `null` in the data it was hidden for privacy: show "fewer than 5 customers".
- A pie chart is used once, for card type (3 slices).

## Views and data keys

### Summary
- First view, for non-technical readers. Seven items in three groups (fewer failed payments, lower credit risk, grow revenue). Each item has three parts: what we found, what we will do (with an owner team), what we expect. Expected results are example targets, not predictions. A closing card lists what the data cannot say yet. A button prints the page or saves it as a PDF.

### Marketing
- Four headline cards: `headline.transactions`, `headline.active_customers` (of `headline.customers`), `headline.median_purchase`, `headline.cards`.
- Spend by category, top 8: `spending.top_categories`.
- Purchases by state, top 6: `spending.states`.
- Card type pie: `spending.card_type_share_pct`.
- Bubble map with a Cards and Transactions toggle. Cards: `map_home_cells.cells` (lat_cell, lon_cell, customers, cards). Transactions: `spending.states` (transactions) placed at state centroids. Text: "Customers appear to shop close to where they are" (support: `spending.median_top_state_share_pct`). Note under the map: transactions abroad `spending.place_counts.Abroad` and online `spending.place_counts.Online` are not shown.
- Spend per customer by age group: `spending.by_age_group`. Show the 18-29 group as "5 customers, too few to compare" (`reliable` is false). Insight: spend is flat across age and follows income (`spending.spend_income_correlation`).
- VIP profile (segment only, no names): `vip`.
- Credit limit candidates: `limit_candidates`.

### Customers
- Four headline cards from `customers`: customer count, `median_score`, `median_income`, `median_debt`.
- Region split: `customers.region` (grouped by longitude, say so).
- Credit score bands: `customers.score_band`. Insight uses `score_correlation` and `avg_score_by_card_count`.
- Average cards by age group: `customers.avg_cards_by_age_group`.
- Debt to income distribution: `customers.dti_bins` (insight: `share_debt_above_income_pct`, a fixed 40% cutoff is unusable).
- Debt concentration: `debt_share_top10_pct` and `debt_share_top20_pct`.
- No gender chart and no age histogram.

### Risk
- Headline cards from `errors`: overall rate, insufficient balance count and share of errors, bad PIN count, and share of bad PIN on chip (`bad_pin_by_channel`).
- Grid: `risk_grid` (rows Top to Lowest debt-to-income quartile, columns score bands). Watchlist cells are Top x Poor and Top x Fair, drawn in red. Insight from `watchlist`.
- Error rate by channel: `errors.by_channel`. By state, minimum 500 transactions: `errors.by_state`. By category: `errors.by_category`. Over time: `errors.by_month` as a line.
- Stretched customers and errors: `stretched_vs_errors.by_dti_tier`. This is a null result. Say plainly that indebted customers do not have more errors.
- Credit limit proxy: `credit_limit_errors`.
- Unusual transactions: `flags`. Wording: "flagged by rule, not confirmed fraud".

### Transactions
- Filters: customer ID (list from `data/customers_index.json`, with the number of flagged payments), category, card type, "errors only", "flagged only".
- Load `data/tx/<id>.json` when a customer is chosen. Columns: date, category, location, card type, channel, error, amount. Newest first, 25 rows per page.
- Summary line: number of transactions and number with errors for the chosen customer.
- Show the customer ID only. No other customer detail.

### Method
- Data handling table with counts, taken from `docs/cleaning_report.md` and `docs/findings.md`.
- Definitions: debt to income (total debt / yearly income, quartiles), score bands (under 580, 580-669, 670-739, 740 and over), VIP, watchlist, active customer.
- Limits: 303 of 2,000 customers have transactions, one score and one income per customer, no fraud labels, regions by longitude, 45 estimated latitudes, no balance or overdue data.

## Privacy

- Never load or reference `data/raw/`. Never show names, addresses, card numbers or exact coordinates (none exist in the cleaned data).
- Do not add any field to the customer files beyond what is listed above.

## Numbers that differ from earlier sketches (the data files are right)

Median purchase $34.26. Purchases by state exclude refunds (California $927k). Insufficient balance errors 1,773 and bad PIN 395. Abroad transactions 1,185. 1,462 of 2,000 customers appear on the home map.
