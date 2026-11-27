"""
Independent check of the figures in data/aggregates/metrics.json.

It loads the cleaned CSV files into an in-memory SQLite database and
recomputes the main numbers with plain SQL, without using any code from
src/02_metrics.py. If a number disagrees, the script says which one.

Run from the project folder:  python tests/check_metrics.py
"""
import json
import sqlite3
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
m = json.loads((ROOT / "data/aggregates/metrics.json").read_text())

db = sqlite3.connect(":memory:")
for name in ["customers", "cards", "transactions"]:
    pd.read_csv(ROOT / f"data/clean/{name}.csv", low_memory=False).to_sql(name, db, index=False)


def one(sql):
    return db.execute(sql).fetchone()[0]


def median(sql_where):
    count = one(f"select count(*) from transactions where {sql_where}")
    rows = db.execute(f"select amount from transactions where {sql_where} order by amount "
                      f"limit {2 - count % 2} offset {(count - 1) // 2}").fetchall()
    return sum(r[0] for r in rows) / len(rows)


results = []


def check(name, expected, actual, tol=0.006):
    ok = abs(expected - actual) <= tol * max(1, abs(expected))
    results.append(ok)
    print(("ok   " if ok else "FAIL ") + f"{name}: SQL {expected:,.2f} | metrics {actual:,.2f}")


check("transactions", one("select count(*) from transactions"), m["headline"]["transactions"])
check("active customers", one("select count(distinct customer_id) from transactions"), m["headline"]["active_customers"])
check("cards", one("select count(*) from cards"), m["headline"]["cards"])
check("total purchases", one("select sum(amount) from transactions where amount >= 0"), m["headline"]["total_purchases"])
check("median purchase", median("amount >= 0"), m["headline"]["median_purchase"])
check("errors", one("select count(*) from transactions where has_error = 1"), m["errors"]["errors"])
check("insufficient balance", one("select count(*) from transactions where err_insufficient_balance = 1"),
      m["errors"]["type_counts"]["insufficient_balance"])
check("bad PIN", one("select count(*) from transactions where err_bad_pin = 1"), m["errors"]["type_counts"]["bad_pin"])
check("online transactions", one("select count(*) from transactions where place = 'Online'"), m["spending"]["place_counts"]["Online"])
check("abroad transactions", one("select count(*) from transactions where place = 'Abroad'"), m["spending"]["place_counts"]["Abroad"])

top = m["spending"]["top_categories"][0]
check("top category spend", one(f"select sum(amount) from transactions where amount >= 0 and category = '{top['category']}'"), top["spend"])
ca = next(s for s in m["spending"]["states"] if s["state"] == "CA")
check("California purchases", one("select sum(amount) from transactions where amount >= 0 and place = 'US' and merchant_state = 'CA'"), ca["spend"])

mt = next(r for r in m["errors"]["by_category"] if r["category"] == "Money Transfer")
check("money transfer error rate %", one("select 100.0 * sum(has_error) / count(*) from transactions where category = 'Money Transfer'"),
      mt["error_rate_pct"], tol=0.01)
check("credit share of transactions %",
      one("select 100.0 * count(*) from transactions t join cards c using (card_id) where c.card_type = 'Credit'")
      / m["headline"]["transactions"], m["spending"]["card_type_share_pct"]["Credit"], tol=0.01)
check("transactions over $1,000", one("select count(*) from transactions where amount > 1000"), m["flags"]["large_over_1000"])

# debt share of the top 10% of customers
debts = [r[0] for r in db.execute("select total_debt from customers order by total_debt desc")]
check("top 10% debt share %", 100 * sum(debts[:len(debts) // 10]) / sum(debts), m["customers"]["debt_share_top10_pct"], tol=0.01)

# watchlist: top quarter of debt to income, score under 670
dti = sorted(r[0] for r in db.execute("select total_debt * 1.0 / yearly_income from customers where yearly_income is not null"))
pos = 0.75 * (len(dti) - 1)
q3 = dti[int(pos)] + (pos - int(pos)) * (dti[min(int(pos) + 1, len(dti) - 1)] - dti[int(pos)])
check("watchlist customers",
      one(f"select count(*) from customers where yearly_income is not null and total_debt * 1.0 / yearly_income > {q3} and credit_score < 670"),
      m["watchlist"]["customers"], tol=0.0)

# the risk grid adds up to every customer with a usable income
grid_total = sum(v for row in m["risk_grid"].values() for v in row.values() if v is not None)
check("risk grid total", one("select count(*) from customers where yearly_income is not null"), grid_total, tol=0.0)

print(f"\n{sum(results)} of {len(results)} checks passed")
sys.exit(0 if all(results) else 1)
