"""
Step 1: clean the Aurora Bank files and remove sensitive fields.

Reads the four Excel files in data/raw/ and writes four CSV files to
data/clean/, plus a short report of everything that was changed
(docs/cleaning_report.md).

Run from the project folder:  python src/01_clean.py
"""
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW, CLEAN, DOCS = ROOT / "data/raw", ROOT / "data/clean", ROOT / "docs"
CLEAN.mkdir(exist_ok=True)
DOCS.mkdir(exist_ok=True)

US_CODES = set("""AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN
MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY""".split())

log = []  # lines for the cleaning report


def note(text):
    print(text)
    log.append(text)


def money(series):
    """'$29,278' -> 29278.0"""
    return pd.to_numeric(series.astype(str).str.replace(r"[$,]", "", regex=True), errors="coerce")


# ---------------------------------------------------------------- customers
users = pd.read_excel(RAW / "users_data.xlsx")
n_users = len(users)


# Excel turned some latitudes such as 27.08 into the date 27 Aug 2024.
# Rebuild them as day + month/100. This can be off by up to about 0.5 degrees
# (27.5 and 27.05 both become 27 May), so the rows are flagged.
def fix_latitude(v):
    if isinstance(v, (datetime, pd.Timestamp)):
        return v.day + v.month / 100
    return pd.to_numeric(v, errors="coerce")


users["lat_recovered"] = users["latitude"].map(lambda v: isinstance(v, (datetime, pd.Timestamp)))
users["lat"] = users["latitude"].map(fix_latitude)
note(f"Latitude: {users.lat_recovered.sum()} values were dates and were rebuilt (flagged lat_recovered).")

for col in ["per_capita_income", "yearly_income", "total_debt"]:
    users[col] = money(users[col])

# Incomes of $1,000 or less are placeholders, not real incomes.
low_income = users["yearly_income"] <= 1000
users["income_missing"] = low_income
users.loc[low_income, "yearly_income"] = np.nan
note(f"Yearly income of $1,000 or less: {low_income.sum()} customers set to missing.")
zero_pc = users["per_capita_income"] == 0
users.loc[zero_pc, "per_capita_income"] = np.nan
note(f"Per-capita income of $0: {zero_pc.sum()} customers set to missing.")

# Debt to income: total debt divided by yearly income (income must be usable).
users["dti"] = users["total_debt"] / users["yearly_income"]
users["dti_tier"] = pd.qcut(users["dti"], 4, labels=["Lowest", "Second", "Third", "Top"])

users["score_band"] = pd.cut(users["credit_score"], [0, 579, 669, 739, 900],
                             labels=["Poor", "Fair", "Good", "Very good"])
users["age_band"] = pd.cut(users["current_age"], [17, 24, 34, 44, 54, 64, 120],
                           labels=["18-24", "25-34", "35-44", "45-54", "55-64", "65+"])
users["age_group"] = pd.cut(users["current_age"], [17, 29, 44, 64, 120],
                            labels=["18-29", "30-44", "45-64", "65+"])
users["region"] = pd.cut(users["longitude"], [-200, -105, -87, -50], labels=["West", "Central", "East"])
users["lat_cell"] = np.round(users["lat"])   # 1 degree map cells instead of exact coordinates
users["lon_cell"] = np.round(users["longitude"])

# Remove what the analysis never needs: address, exact coordinates, birth date parts.
users = users.drop(columns=["address", "latitude", "lat", "longitude", "birth_year", "birth_month"])
users = users.rename(columns={"id": "customer_id"})

# ---------------------------------------------------------------- cards
cards = pd.read_excel(RAW / "cards_data.xlsx")
cards["credit_limit"] = money(cards["credit_limit"])
cards = cards.drop(columns=["card_number", "cvv"])
cards = cards.rename(columns={"id": "card_id", "client_id": "customer_id"})
note("Cards: card number and CVV removed.")

# ---------------------------------------------------------------- merchant codes
mcc = pd.read_excel(RAW / "mcc_codes.xlsx").rename(columns={"Description": "category"})

# ---------------------------------------------------------------- transactions
tx = pd.read_excel(RAW / "transactions_data.xlsx")
n_tx = len(tx)
tx = tx.rename(columns={"id": "transaction_id", "client_id": "customer_id"})
tx["is_refund"] = tx["amount"] < 0
tx["is_online"] = tx["merchant_city"].eq("ONLINE")
tx["place"] = np.where(tx["is_online"], "Online",
              np.where(tx["merchant_state"].isin(US_CODES), "US", "Abroad"))
tx["has_error"] = tx["errors"].notna()
err = tx["errors"].fillna("")
tx["err_insufficient_balance"] = err.str.contains("Insufficient")
tx["err_bad_pin"] = err.str.contains("Bad PIN")
tx["err_technical"] = err.str.contains("Technical")
tx["err_other"] = tx["has_error"] & ~(tx.err_insufficient_balance | tx.err_bad_pin | tx.err_technical)
tx["month"] = tx["date"].dt.to_period("M").astype(str)
tx = tx.merge(mcc, left_on="mcc", right_on="mcc_id", how="left").drop(columns=["mcc_id", "zip"])
note(f"Transactions: {tx.is_refund.sum()} refunds ({tx.is_refund.mean():.1%}) flagged, left out of spend later.")
note(f"Transactions: {(tx.place == 'Online').sum()} online, {(tx.place == 'Abroad').sum()} abroad, "
     f"{(tx.place == 'US').sum()} in the US.")

# ---------------------------------------------------------------- checks
assert len(users) == n_users and len(tx) == n_tx, "row count changed"
assert tx["customer_id"].isin(users["customer_id"]).all(), "transaction without a customer"
assert tx["card_id"].isin(cards["card_id"]).all(), "transaction without a card"
assert tx["category"].notna().all(), "transaction without a merchant category"
banned = {"address", "latitude", "longitude", "card_number", "cvv", "birth_year", "birth_month"}
for name, df in {"customers": users, "cards": cards, "transactions": tx}.items():
    assert not banned & set(df.columns), f"sensitive column left in {name}"
note("Checks passed: row counts unchanged, all keys match, no sensitive columns left.")

users.to_csv(CLEAN / "customers.csv", index=False)
cards.to_csv(CLEAN / "cards.csv", index=False)
mcc.to_csv(CLEAN / "merchant_categories.csv", index=False)
tx.to_csv(CLEAN / "transactions.csv", index=False)

(DOCS / "cleaning_report.md").write_text(
    "# Cleaning report\n\nWritten by src/01_clean.py each time it runs.\n\n"
    + "\n".join(f"- {line}" for line in log) + "\n")
