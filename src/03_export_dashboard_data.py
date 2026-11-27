"""
Step 3: prepare the data files the dashboard loads.

Writes to dashboard/data/:
  metrics.json          copy of data/aggregates/metrics.json
  customers_index.json  one line per customer who has transactions
  tx/<customer_id>.json that customer's transactions, newest first

The dashboard loads one small file per customer instead of the whole
transactions table, so the page stays fast.

Run from the project folder:  python src/03_export_dashboard_data.py
"""
import json
import shutil
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dashboard/data"
(OUT / "tx").mkdir(parents=True, exist_ok=True)

shutil.copy(ROOT / "data/aggregates/metrics.json", OUT / "metrics.json")

tx = pd.read_csv(ROOT / "data/clean/transactions.csv", low_memory=False, parse_dates=["date"])
cards = pd.read_csv(ROOT / "data/clean/cards.csv", usecols=["card_id", "card_type"])
tx = tx.merge(cards, on="card_id").sort_values("date", ascending=False)

tx["location"] = tx.merchant_city.where(~tx.is_online, "Online")
tx["location"] = tx.location.where(tx.is_online, tx.location + ", " + tx.merchant_state.astype(str))
tx["channel"] = tx.use_chip.str.replace(" Transaction", "", regex=False)
tx["error"] = tx.errors.fillna("")
tx["when"] = tx.date.dt.strftime("%Y-%m-%d %H:%M")

# label for payments the rules flagged (list made by src/02_metrics.py)
flags = pd.read_csv(ROOT / "data/aggregates/flagged_transactions.csv")
names = {"flag_large": "Over $1,000", "flag_vs_own": "Far above usual", "flag_fast_travel": "Two states in 15 min"}
flags["flag"] = flags[list(names)].apply(lambda r: ", ".join(names[c] for c in names if r[c]), axis=1)
tx = tx.merge(flags[["transaction_id", "flag"]], on="transaction_id", how="left")
tx["flag"] = tx["flag"].fillna("")

index = []
for customer_id, g in tx.groupby("customer_id"):
    rows = g[["when", "category", "location", "card_type", "channel", "error", "amount", "flag"]].values.tolist()
    (OUT / "tx" / f"{customer_id}.json").write_text(
        json.dumps({"columns": ["date", "category", "location", "card_type", "channel", "error", "amount", "flag"],
                    "rows": rows}, separators=(",", ":")))
    index.append({"id": int(customer_id), "transactions": len(g), "errors": int(g.has_error.sum()), "flagged": int((g.flag != "").sum())})

(OUT / "customers_index.json").write_text(json.dumps(sorted(index, key=lambda r: r["id"]), separators=(",", ":")))
print(f"wrote {len(index)} customer files to {OUT}")
