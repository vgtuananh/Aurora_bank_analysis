# Findings

All figures come from `data/aggregates/metrics.json`, produced by `src/02_metrics.py`.

Read these first:
- Only 303 of 2,000 customers have transactions, so spending and error results describe those 303.
- Purchases exclude refunds. Total purchases are $7.71 million and the median purchase is $34.26.
- Nothing here shows cause and effect. The data covers one bank over 34 months and has no fraud labels.

## Marketing and personalisation

**1. Who are the high-net-worth customers, and how do Gen Z and middle-aged customers spend?**
The top 10% by yearly income minus total debt is 200 customers. Their median income is $54,068, their median debt is only $1,580 and their median credit score is 731. They skew older: 70 are 65 or over and 60 are 45 to 64. 110 live in the East region and 108 are women.
Gen Z cannot be compared. Only 5 customers aged 18 to 29 have any transactions. Among the older groups, spend per customer is almost the same (about $25,000 to $26,000), and spend follows income (correlation 0.46), not age.

**2. Which categories take the largest share of spending, and why do some fail more?**
Service stations ($649k), money transfer ($597k) and grocery stores ($502k) lead. Among categories with at least 1,000 transactions, the highest error rates are family clothing (3.41%), local commuter transport (3.12%) and money transfer (3.11%). Travel does not appear in the top eight, and department stores (2.36%) are only moderately above average. Money transfer matters most because it combines high spend with 7,257 transactions at a high error rate. The data cannot say why these fail.

**3. Debit or credit, and who could get a higher limit?**
Debit is 63.6% of transactions, credit 30.6% and prepaid 5.8%. Of 219 active customers with a credit card, 50 have a score of 670 or higher and put 33% or less of their purchases on credit. They are the candidates for a limit offer. Their median score is 724.

**4. Which areas have the most purchasing power?**
By purchases, California ($927k), Texas ($722k) and New York ($506k) lead, followed by Florida ($284k). The median active customer makes 92% of their US transactions in a single state, so customers appear to shop close to where they are. Customer home location is only available as map cells, not states.

**5. Who should be in a VIP campaign?**
36 of the 200 high-net-worth customers have transactions, and all 36 bought in at least 90% of months. Their average spend is about $33,900 against roughly $25,000 for all active customers.

## Risk and credit

**6. Who is at risk from debt?**
The brief's 40% debt-to-income cutoff cannot be used. The data holds total debt, not monthly payments, and 67% of customers owe more than a year's income. I used quartiles instead. The watchlist is the top quarter by debt to income with a poor or fair credit score: 135 customers (6.8%), holding 12.8% of all debt. Only 14 of them have transactions.

**7. Which transactions look unusual?**
There are 122 purchases above $1,000, where the 99th percentile is $327. A further rule flags purchases at least 10 times the customer's own median and at least $500 (417), and 31 cases of the same card used in two states within 15 minutes. In total 446 transactions are flagged, across 191 customers. These are flags from rules, not fraud findings.

**8. Where do errors concentrate?**
The overall error rate is 1.74% (2,738 transactions). It is spread fairly evenly:
- By card: debit 1.80%, credit 1.66%, prepaid 1.50%.
- By channel: online 2.50%, swipe 1.74%, chip 1.62%.
- By state, with at least 500 transactions: Louisiana 3.13%, Florida 2.54%, Pennsylvania 2.44%, Kentucky 2.42%, North Carolina 2.23%.
- Over time: the monthly rate moves between 1.35% and 2.13% with no clear trend.

Insufficient balance causes 1,773 errors (65%). Bad PIN causes 395 (0.25% of transactions), and 293 of those happen on chip transactions.
I expected indebted customers to hit more errors. They do not: the error rate is 1.60% in the top debt-to-income tier and 1.71% to 1.86% in the others.

**9. Spending beyond limit.**
The data has no balances or overdue amounts, so this cannot be measured directly. As a proxy, insufficient balance errors on credit cards range from 1.13% to 1.41% across four credit limit bands, with no clear pattern.

**10. Limit policy for customers with rising income and settled debt.**
This cannot be answered. Each customer has one income and one debt figure, with no history, so rising income and settled debt cannot be identified. Income and debt over time would be needed.

## Customers

- The median credit score is 712. Credit score has almost no link to income (0.00), age (-0.01) or debt (-0.10). Its strongest link is with the number of cards: 692 on average with 1 or 2 cards and 731 with 5 or more.
- The average number of cards rises with age, from 2.1 for customers under 30 to 4.4 for those 65 and over.
- The top 10% of customers hold 27% of all debt and the top 20% hold 44%.

## Proposals

These come from the figures above and have not been tested.

Reducing payment errors:
1. Offer an in-app PIN reset after a failed attempt. Most bad PIN errors (74%) happen on chip transactions.
2. Send low-balance alerts, since insufficient balance is 65% of all errors.
3. Review the money transfer flow, which has the highest error volume of any category.

Keeping high-net-worth customers:
1. Offer rewards on the categories where they spend most, aimed at the 36 customers with steady spending.
2. Give them proactive service and a relationship contact, since the group skews older and has little debt.
