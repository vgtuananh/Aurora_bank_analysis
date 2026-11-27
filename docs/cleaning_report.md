# Cleaning report

Written by src/01_clean.py each time it runs.

- Latitude: 45 values were dates and were rebuilt (flagged lat_recovered).
- Yearly income of $1,000 or less: 8 customers set to missing.
- Per-capita income of $0: 15 customers set to missing.
- Cards: card number and CVV removed.
- Transactions: 8184 refunds (5.2%) flagged, left out of spend later.
- Transactions: 17921 online, 1185 abroad, 138118 in the US.
- Checks passed: row counts unchanged, all keys match, no sensitive columns left.
