"""
Step 2: work out every figure the dashboard shows.

Reads data/clean/, writes data/aggregates/metrics.json and
data/aggregates/flagged_transactions.csv.

Rules used throughout
- Spend means purchases only: refunds (negative amounts) are left out.
- "Active customer" means a customer with at least one transaction.
- Groups with fewer than 5 customers are hidden (set to None).
- Error rates for places and categories need a minimum number of transactions,
  because a rate from 29 transactions says very little.

Run from the project folder:  python src/02_metrics.py
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
CLEAN, OUT = ROOT / "data/clean", ROOT / "data/aggregates"
OUT.mkdir(parents=True, exist_ok=True)

MIN_GROUP = 5        # fewest customers a group may have before it is hidden
MIN_TX_STATE = 500   # fewest transactions for a state error rate
MIN_TX_CATEGORY = 1000

cust = pd.read_csv(CLEAN / "customers.csv")
cards = pd.read_csv(CLEAN / "cards.csv")
tx = pd.read_csv(CLEAN / "transactions.csv", low_memory=False, parse_dates=["date"])

tx = tx.merge(cards[["card_id", "card_type", "credit_limit"]], on="card_id")
tx = tx.merge(cust[["customer_id", "age_group", "score_band", "dti_tier", "yearly_income",
                    "total_debt", "credit_score", "num_credit_cards", "gender", "region"]],
              on="customer_id")
spend = tx[~tx.is_refund]
n_months = tx["month"].nunique()
res = {}


# ------------------------------------------------------------------ helpers
def counts(series):
    return {str(k): int(v) for k, v in series.value_counts().sort_index().items()}


def num(x, digits=1):
    return None if pd.isna(x) else round(float(x), digits)


def error_table(df, by, min_n):
    t = df.groupby(by).agg(transactions=("transaction_id", "size"), errors=("has_error", "sum"))
    t = t[t.transactions >= min_n]
    t["error_rate_pct"] = (t.errors / t.transactions * 100).round(2)
    return t.sort_values("error_rate_pct", ascending=False)


def records(df):
    return json.loads(df.reset_index().to_json(orient="records"))


# ------------------------------------------------------------------ headline
active = tx["customer_id"].nunique()
res["headline"] = {
    "transactions": len(tx), "customers": len(cust), "active_customers": int(active),
    "cards": len(cards), "months": int(n_months),
    "first_date": str(tx.date.min().date()), "last_date": str(tx.date.max().date()),
    "median_purchase": num(spend.amount.median(), 2),
    "total_purchases": num(spend.amount.sum(), 0),
}

# ------------------------------------------------------------------ customers
age_band = counts(cust.age_band)
debt_bins = pd.cut(cust.total_debt, [-1, 0, 25_000, 50_000, 75_000, 100_000, 150_000, 1e9],
                   labels=["No debt", "Under 25k", "25-50k", "50-75k", "75-100k", "100-150k", "150k+"])
dti_bins = pd.cut(cust.dti, [-0.01, 0.001, 0.5, 1, 1.5, 2, 3, 99],
                  labels=["No debt", "Under 0.5", "0.5-1", "1-1.5", "1.5-2", "2-3", "3+"])
debt_sorted = cust.total_debt.sort_values(ascending=False)
res["customers"] = {
    "gender": counts(cust.gender), "age_band": age_band, "region": counts(cust.region),
    "score_band": counts(cust.score_band), "debt_bins": counts(debt_bins),
    "dti_bins": counts(dti_bins), "dti_customers": int(cust.dti.notna().sum()),
    "median_score": num(cust.credit_score.median(), 0),
    "median_income": num(cust.yearly_income.median(), 0),
    "median_debt": num(cust.total_debt.median(), 0),
    "share_debt_above_income_pct": num((cust.dti > 1).sum() / cust.dti.notna().sum() * 100),
    "debt_share_top10_pct": num(debt_sorted.head(len(cust) // 10).sum() / debt_sorted.sum() * 100),
    "debt_share_top20_pct": num(debt_sorted.head(len(cust) // 5).sum() / debt_sorted.sum() * 100),
    "avg_cards_by_age_group": {k: num(v, 2) for k, v in cust.groupby("age_group").num_credit_cards.mean().items()},
    "avg_score_by_card_count": {k: num(v, 0) for k, v in
                                cust.groupby(pd.cut(cust.num_credit_cards, [0, 2, 4, 9],
                                                    labels=["1-2 cards", "3-4 cards", "5+ cards"]),
                                             observed=True).credit_score.mean().items()},
    "score_correlation": {c: num(cust["credit_score"].corr(cust[c]), 2)
                          for c in ["yearly_income", "total_debt", "current_age", "num_credit_cards", "dti"]},
}

# map cells: customers and cards per 1 degree cell, small cells hidden
cells = cust.dropna(subset=["lat_cell"]).groupby(["lat_cell", "lon_cell"]).agg(
    customers=("customer_id", "size"), cards=("num_credit_cards", "sum")).reset_index()
shown = cells[cells.customers >= MIN_GROUP]
res["map_home_cells"] = {"cells": records(shown.sort_values("cards", ascending=False).set_index("lat_cell")),
                         "customers_shown": int(shown.customers.sum()),
                         "customers_located": int(cells.customers.sum())}

# ------------------------------------------------------------------ spending
us = tx[tx.place == "US"]
by_cat = spend.groupby("category").amount.agg(["sum", "size"]).sort_values("sum", ascending=False)
by_state = spend[spend.place == "US"].groupby("merchant_state").amount.agg(["sum", "size"])
state_err = us.groupby("merchant_state").agg(transactions=("transaction_id", "size"), errors=("has_error", "sum"))
res["spending"] = {
    "top_categories": [{"category": k, "spend": num(v["sum"], 0), "transactions": int(v["size"])}
                       for k, v in by_cat.head(10).iterrows()],
    "states": [{"state": k, "spend": num(v["sum"], 0), "transactions": int(v["size"]),
                "error_rate_pct": num(state_err.loc[k].errors / state_err.loc[k].transactions * 100, 2)}
               for k, v in by_state.sort_values("sum", ascending=False).iterrows()],
    "card_type_share_pct": {k: num(v * 100) for k, v in tx.card_type.value_counts(normalize=True).items()},
    "channel_share_pct": {k: num(v * 100) for k, v in tx.use_chip.value_counts(normalize=True).items()},
    "place_counts": counts(tx.place),
}

# customers who shop in one state: share of a customer's US transactions in their top state
top_state_share = us.groupby("customer_id").merchant_state.agg(lambda s: s.value_counts(normalize=True).iloc[0])
res["spending"]["median_top_state_share_pct"] = num(top_state_share.median() * 100)

# spend by age group among active customers
per_cust = spend.groupby("customer_id").agg(spend=("amount", "sum"), n=("transaction_id", "size"))
pc = per_cust.join(cust.set_index("customer_id")[["age_group", "num_credit_cards", "credit_score", "yearly_income"]])
age_tbl = pc.groupby("age_group").agg(customers=("spend", "size"), avg_spend=("spend", "mean"),
                                      avg_transactions=("n", "mean"), avg_cards=("num_credit_cards", "mean"))
age_tbl["reliable"] = age_tbl.customers >= 30
res["spending"]["by_age_group"] = records(age_tbl.round(1))
res["spending"]["spend_income_correlation"] = num(pc.spend.corr(pc.yearly_income), 2)

# ------------------------------------------------------------------ VIP and limit candidates
valid = cust.dropna(subset=["yearly_income"]).copy()
valid["net"] = valid.yearly_income - valid.total_debt
vip = valid[valid.net >= valid.net.quantile(0.9)]
months_active = spend.groupby("customer_id").month.nunique()
steady = months_active[months_active >= 0.9 * n_months].index
vip_active = vip[vip.customer_id.isin(per_cust.index)]
vip_steady = vip[vip.customer_id.isin(steady)]
res["vip"] = {
    "vip_customers": len(vip), "vip_with_transactions": len(vip_active), "vip_steady": len(vip_steady),
    "vip_gender": counts(vip.gender), "vip_region": counts(vip.region), "vip_age_group": counts(vip.age_group),
    "vip_median_score": num(vip.credit_score.median(), 0), "vip_median_income": num(vip.yearly_income.median(), 0),
    "vip_median_debt": num(vip.total_debt.median(), 0),
    "vip_steady_avg_spend": num(per_cust.loc[per_cust.index.isin(vip_steady.customer_id)].spend.mean(), 0)
    if len(vip_steady) >= MIN_GROUP else None,
    "rule": "top 10% by yearly income minus total debt; steady = purchases in at least 90% of months",
}

credit_tx = spend.assign(is_credit=spend.card_type.eq("Credit"))
share = credit_tx.groupby("customer_id").is_credit.mean()
has_credit = cards[cards.card_type == "Credit"].customer_id.unique()
share = share[share.index.isin(has_credit)]
cutoff = share.quantile(0.25)
cand_ids = share[(share <= cutoff)].index.intersection(cust[cust.credit_score >= 670].customer_id)
res["limit_candidates"] = {
    "active_with_credit_card": int(len(share)), "low_use_cutoff_pct": num(cutoff * 100),
    "candidates": int(len(cand_ids)),
    "median_score": num(cust[cust.customer_id.isin(cand_ids)].credit_score.median(), 0) if len(cand_ids) >= MIN_GROUP else None,
    "rule": "score 670 or higher and credit card share of purchases in the lowest quarter",
}

# ------------------------------------------------------------------ risk: debt, score, watchlist
grid = cust.groupby(["dti_tier", "score_band"], observed=True).size().unstack(fill_value=0)
grid = grid.reindex(index=["Top", "Third", "Second", "Lowest"], columns=["Poor", "Fair", "Good", "Very good"], fill_value=0)
res["risk_grid"] = {r: {c: (int(v) if v >= MIN_GROUP else None) for c, v in row.items()} for r, row in grid.iterrows()}
watch = cust[(cust.dti_tier == "Top") & cust.score_band.isin(["Poor", "Fair"])]
res["watchlist"] = {"customers": len(watch), "share_of_customers_pct": num(len(watch) / len(cust) * 100),
                    "share_of_total_debt_pct": num(watch.total_debt.sum() / cust.total_debt.sum() * 100),
                    "rule": "top quarter by debt to income with a poor or fair credit score"}
res["watchlist"]["active_customers"] = int(watch.customer_id.isin(per_cust.index).sum())

# ------------------------------------------------------------------ risk: errors
err_cols = ["err_insufficient_balance", "err_bad_pin", "err_technical", "err_other"]
res["errors"] = {
    "overall_pct": num(tx.has_error.mean() * 100, 2), "errors": int(tx.has_error.sum()),
    "type_counts": {c.replace("err_", ""): int(tx[c].sum()) for c in err_cols},
    "by_channel": records(error_table(tx, "use_chip", 1)),
    "by_card_type": records(error_table(tx, "card_type", 1)),
    "by_category": records(error_table(tx, "category", MIN_TX_CATEGORY).head(8)),
    "by_state": records(error_table(us, "merchant_state", MIN_TX_STATE).head(8)),
    "by_month": records(error_table(tx, "month", 1).sort_index()),
    "bad_pin_by_channel": counts(tx[tx.err_bad_pin].use_chip),
}

# do stretched customers hit more payment errors? Compared as error rate per transaction.
def rate_by(col):
    t = tx.dropna(subset=[col]).groupby(col, observed=True).agg(
        customers=("customer_id", "nunique"), transactions=("transaction_id", "size"),
        errors=("has_error", "sum"), balance_errors=("err_insufficient_balance", "sum"))
    t["error_rate_pct"] = (t.errors / t.transactions * 100).round(2)
    t["balance_error_rate_pct"] = (t.balance_errors / t.transactions * 100).round(2)
    return records(t)

res["stretched_vs_errors"] = {"by_dti_tier": rate_by("dti_tier"), "by_score_band": rate_by("score_band"),
                              "note": "active customers only; Poor score band has 5 customers"}

# insufficient balance on credit cards, by credit limit
cc = tx[(tx.card_type == "Credit") & tx.credit_limit.notna()].copy()
cc["limit_band"] = pd.qcut(cc.credit_limit, 4, labels=["Lowest limits", "Second", "Third", "Highest limits"])
res["credit_limit_errors"] = records(cc.groupby("limit_band", observed=True).agg(
    transactions=("transaction_id", "size"), insufficient=("err_insufficient_balance", "sum"))
    .assign(rate_pct=lambda d: (d.insufficient / d.transactions * 100).round(2)))

# ------------------------------------------------------------------ risk: unusual transactions
cust_median = spend.groupby("customer_id").amount.median()
tx["cust_median"] = tx.customer_id.map(cust_median)
tx["flag_large"] = tx.amount > 1000
tx["flag_vs_own"] = (tx.amount >= 10 * tx.cust_median) & (tx.amount >= 500)
t2 = tx[tx.place == "US"].sort_values(["card_id", "date"])
prev_state, prev_time = t2.groupby("card_id").merchant_state.shift(), t2.groupby("card_id").date.shift()
fast = (t2.merchant_state != prev_state) & prev_state.notna() & ((t2.date - prev_time).dt.total_seconds() <= 900)
tx["flag_fast_travel"] = tx.transaction_id.isin(t2[fast].transaction_id)
flag_cols = ["flag_large", "flag_vs_own", "flag_fast_travel"]
flagged = tx[tx[flag_cols].any(axis=1)]
flagged[["transaction_id", "customer_id", "date", "amount", "category"] + flag_cols].to_csv(
    OUT / "flagged_transactions.csv", index=False)
res["flags"] = {
    "p99_amount": num(spend.amount.quantile(0.99), 0),
    "large_over_1000": int(tx.flag_large.sum()),
    "ten_times_own_median_and_500": int(tx.flag_vs_own.sum()),
    "different_state_within_15_min": int(tx.flag_fast_travel.sum()),
    "any_flag": int(len(flagged)), "customers_flagged": int(flagged.customer_id.nunique()),
    "top_categories_large": dict(sorted(counts(tx[tx.flag_large].category).items(), key=lambda kv: -kv[1])[:5]),
    "note": "Flags are rules, not confirmed fraud: the data has no fraud labels.",
}

with open(OUT / "metrics.json", "w") as f:
    json.dump(res, f, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
print("wrote", OUT / "metrics.json", "and", len(flagged), "flagged transactions")
