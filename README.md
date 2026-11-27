# Aurora Bank analysis

An analysis of customers, card spending and payment risk at a retail bank, with an interactive dashboard and a plain-language summary for non-technical staff.

**Live dashboard: https://vgtuananh.github.io/Aurora_bank_analysis/dashboard/**

<!-- After you publish, add screenshots to docs/images/ and remove the comment marks around these lines:
![Summary page](docs/images/summary.png)
![Risk page](docs/images/risk.png)
-->

## The question

The bank wants to grow card spending without taking on more bad debt. I looked at its customers, cards and card transactions to answer:

- Who are the customers, and who are the high-value ones?
- Where does card spending go, and where do payments fail?
- Which customers carry the most debt risk?
- Which payments look unusual?

The dashboard has six views: **Summary** (findings, actions and expected results in plain language), **Marketing**, **Customers**, **Risk**, **Transactions** (a payment list you can filter by customer, with flagged payments) and **Method** (how the data was prepared and what it cannot show).

## What I found

- **1.74% of card payments fail** (2,738 of 157,224). 65% of failures are caused by insufficient balance (1,773).
- **Money transfer** is the second-largest spending category, and 3.11% of its payments fail.
- **Wrong PIN** failures are rare (395), and 74% of them are chip payments.
- **135 customers (6.8%)** have high debt compared with their income and a low credit score. They hold 12.8% of all debt. Only 14 of them have card payments.
- **446 payments across 191 customers** were flagged by simple rules (122 over $1,000, 417 far above the customer's usual spending, 31 using one card in two states within 15 minutes). A flag is not proof of fraud.
- **50 customers** have a good credit score but use credit cards for a third or less of their purchases, so they are candidates for a credit limit offer.
- **Customers who are more indebted do not have more payment errors.** The error rate is 1.60% in the highest debt quarter and 1.71% to 1.86% in the others.
- **Credit score** has almost no link to income or age. Its strongest link is the number of cards held.

The full answers, including the proposals, are in [docs/findings.md](docs/findings.md).

## About the data

| File | What it holds | Rows |
|---|---|---|
| users_data | Customer age, gender, income, debt, credit score, location | 2,000 |
| cards_data | Card brand, type, limit, account dates | 6,146 |
| transactions_data | Card transactions, Jan 2022 to Oct 2024 | 157,224 |
| mcc_codes | Merchant category names | 109 |

The data comes from the Aurora Bank data challenge. The original Excel files are not stored in this repo.

## How I worked

1. **Clean the data** (`src/01_clean.py`). Money fields stored as text such as `$29,278` were converted to numbers. 45 customer latitudes had been turned into dates by Excel (27.08 became 27 August), so I rebuilt them and marked them as estimates. 8 incomes of $1,000 or less and 15 per-capita incomes of $0 were treated as missing so they could not distort debt-to-income. Refunds (5.2% of transactions) were flagged so they stay out of spending totals.
2. **Remove sensitive fields.** Card numbers, CVV codes, street addresses, exact coordinates and birth dates are removed before any analysis. Locations are kept only as 1 degree map areas, and groups smaller than 5 customers are hidden.
3. **Work out the figures** (`src/02_metrics.py`). Every number on the dashboard is calculated here and saved to `data/aggregates/metrics.json`.
4. **Prepare the dashboard data** (`src/03_export_dashboard_data.py`). One small file per customer keeps the transactions table fast.
5. **Check the numbers** (`tests/check_metrics.py`). It recomputes 18 of the main figures with SQL in a separate in-memory database and compares them with `metrics.json`. All 18 match.
6. **Build the dashboard** (`dashboard/`). Plain HTML, CSS and JavaScript, with D3 for the map. Every figure on the page is read from `metrics.json`.

## Limits

- Only 303 of 2,000 customers have card transactions, so spending and error results describe those 303.
- Only 5 customers aged 18 to 29 have transactions, so young and older customers cannot be compared.
- Each customer has one credit score, one income and one debt figure, so changes over time cannot be measured.
- There are no fraud labels, account balances or overdue amounts. Flags are rules, not findings, and the credit limit view is a stand-in.
- The brief's 40% debt-to-income cutoff could not be used. The data holds total debt, not monthly payments, and 67% of customers owe more than a year's income, so I used quarters instead.
- Card expiry dates are not used. About 70% of transactions happen after the listed expiry date.
- Nothing here shows cause and effect. The "expected results" on the Summary page are example targets, not predictions.

## Run it yourself

You need Python 3.10 or newer. Put the four Excel files in `data/raw/`, then:

```
pip install -r requirements.txt
python src/01_clean.py
python src/02_metrics.py
python src/03_export_dashboard_data.py
python tests/check_metrics.py
```

To view the dashboard on your computer, run this inside the `dashboard` folder and open http://localhost:8000:

```
python -m http.server 8000
```

Opening `index.html` directly will not work, because the page loads its data files.

## Project structure

```
data/raw/           original Excel files (not in the repo)
data/clean/         cleaned CSV files
data/aggregates/    figures used by the dashboard
src/                one script per step, run in order
tests/              independent check of the dashboard figures
docs/               cleaning report, findings and dashboard notes
dashboard/          the dashboard (HTML, CSS, JavaScript)
```

## Tools

Python (pandas), SQL (SQLite), JavaScript and D3. I used Claude, an AI assistant, to help write and review the code and the text. I checked the numbers with the independent SQL test above.

## About me

Vuong Tuan Anh. I am looking for data analyst roles in Vietnam and Australia.
Contact: [add your LinkedIn or email here]
