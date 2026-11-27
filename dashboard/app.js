// Aurora Bank dashboard. Every figure is read from data/metrics.json.
const VIEWS = ["summary", "marketing", "customers", "risk", "transactions", "method"];
const TITLES = {summary: "Summary", marketing: "Marketing", customers: "Customers", risk: "Risk", transactions: "Transactions", method: "Method"};
let M, INDEX;
const $ = id => document.getElementById(id);
const n = x => Math.round(x).toLocaleString("en-US");
const usd = x => x >= 1e6 ? "$" + (x / 1e6).toFixed(2) + "M" : x >= 1e3 ? "$" + Math.round(x / 1e3) + "k" : "$" + Math.round(x);
const pct = x => (x == null ? "n/a" : x.toFixed(1) + "%");
const tip = document.body.appendChild(Object.assign(document.createElement("div"), {id: "tip"}));
const showTip = (e, big, small) => { tip.innerHTML = `<b>${big}</b>${small}`; tip.style.display = "block"; tip.style.left = Math.min(e.clientX + 14, innerWidth - 190) + "px"; tip.style.top = (e.clientY + 14) + "px"; };
const hideTip = () => tip.style.display = "none";
const STAT_HUE = {"Flagged transactions": "warn", "Customers flagged": "warn", "Over $1,000": "warn", "Two states in 15 min": "warn", "Payments that fail": "warn", "Customers to review for debt": "risk", "Payments flagged for review": "warn", "Customers for a credit offer": "money", "Median purchase": "money", "Median yearly income": "money", "Median total debt": "money", "Error rate": "warn", "Insufficient balance": "warn", "Bad PIN": "warn", "Watchlist": "risk"};
const hide = v => v == null ? "under 5" : n(v);

// ---------- small building blocks
const stat = (label, value, sub) => `<div class="stat ${STAT_HUE[label] || "people"}"><span>${label}</span><b>${value}</b><span>${sub || ""}</span></div>`;
const insights = list => `<div class="card ins"><span class="sub">Insights</span>${list.map(t => `<p>${t}</p>`).join("")}</div>`;
// rows: [label, value, shown text]. o.hue: people (blue), money (green), warn (orange).
// o.lit: index of the solid bar (default the first), -1 for none, or "above" for every bar above the line o.ref.
function bars(rows, o = {}) {
  const max = Math.max(...rows.map(r => r[1]), o.ref || 0, 1e-9), hue = o.hue || "people";
  const top = rows.findIndex(r => r[1] === Math.max(...rows.map(x => x[1])));
  const lit = (r, i) => o.lit === "above" ? r[1] > o.ref : i === (o.lit === undefined ? top : o.lit);
  return rows.map((r, i) => `<div class="bar ${hue}${lit(r, i) ? " lit" : ""}" title="${r[0]}: ${r[2]}"><span>${r[0]}</span><div class="trk"><i style="width:${Math.max(r[1] / max * 100, 1)}%"></i>${o.ref ? `<u style="left:${o.ref / max * 100}%" title="Overall rate"></u>` : ""}</div><b>${r[2]}</b></div>`).join("");
}
const chart = (title, sub, body, ins) => `<div class="row"><div class="card"><h3>${title}</h3><span class="sub">${sub}</span>${body}</div>${insights(ins)}</div>`;
const pie = shares => {
  const C = 157.08, keys = Object.keys(shares); let off = 0;
  const color = k => k === "Credit" ? "var(--accent)" : k === "Debit" ? "var(--accent-pale)" : "var(--bar)";
  const arcs = keys.map(k => { const len = shares[k] / 100 * C; const x = `<circle cx="50" cy="50" r="25" fill="none" stroke-width="50" style="stroke:${color(k)}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}"><title>${k}: ${pct(shares[k])}</title></circle>`; off += len; return x; });
  return `<div class="flex" style="justify-content:flex-start;gap:28px;margin-top:12px"><svg width="150" height="150" viewBox="0 0 100 100" role="img" aria-label="Card type share"><g transform="rotate(-90 50 50)">${arcs.join("")}</g></svg><div>${keys.map(k => `<div class="lg"><i style="background:${color(k)}"></i><b style="${k === "Credit" ? "color:var(--accent-ink)" : ""}">${pct(shares[k])}</b> ${k}</div>`).join("")}</div></div>`;
};
const errRows = (list, key, fmt) => list.map(r => [fmt ? fmt(r[key]) : r[key], r.error_rate_pct, r.error_rate_pct.toFixed(2) + "%"]);
const clean = s => String(s).replace(" Transaction", "").replace(/ - .*$/, "").replace(/, .*$/, "");

// ---------- views
function marketing() {
  const h = M.headline, s = M.spending, e = M.errors;
  const cats = s.top_categories.slice(0, 8), st = s.states.slice(0, 6);
  const mt = e.by_category.find(r => r.category === "Money Transfer");
  const ct = s.card_type_share_pct;
  const age = s.by_age_group;
  const small = age.filter(a => !a.reliable);
  return `<h2>Marketing</h2><p class="lead">Where card spending goes and who to reach.</p>
  <div class="stats">${stat("Transactions", n(h.transactions), h.first_date + " to " + h.last_date)}${stat("Active customers", n(h.active_customers), "of " + n(h.customers) + " customers")}${stat("Median purchase", "$" + h.median_purchase.toFixed(2), "refunds excluded")}${stat("Cards on file", n(h.cards), (h.cards / h.customers).toFixed(1) + " per customer")}</div>
  ${chart("Spend by category", "Top 8, purchases in USD", bars(cats.map(c => [clean(c.category), c.spend, usd(c.spend)]), {hue: "money"}),
    [`${clean(cats[0].category)} leads at ${usd(cats[0].spend)}, followed by ${clean(cats[1].category).toLowerCase()} and ${clean(cats[2].category).toLowerCase()}.`,
     mt ? `Money transfer ranks #${cats.findIndex(c => c.category === "Money Transfer") + 1} by spend and fails ${mt.error_rate_pct.toFixed(2)}% of the time, against ${e.overall_pct}% overall.` : ""])}
  ${chart("Purchases by state", "Top 6, USD", bars(st.map(x => [x.state, x.spend, usd(x.spend)]), {hue: "money"}),
    [`${st[0].state} leads with ${usd(st[0].spend)}, ${Math.round((st[0].spend / st[1].spend - 1) * 100)}% ahead of ${st[1].state}.`,
     `The median customer makes ${s.median_top_state_share_pct}% of US transactions in one state, so customers appear to shop close to where they are.`])}
  ${chart("Card type", "Share of all transactions", pie(ct),
    [`Credit cards carry ${pct(ct.Credit)} of transactions, so a credit limit offer touches under a third of card activity.`])}
  <div class="card" style="margin-bottom:12px"><div class="flex"><div><h3>Where customers live and where cards are used</h3><span class="sub" id="mapsub"></span></div><div class="tog"><button id="m1" aria-pressed="true">Cards</button> <button id="m2" aria-pressed="false">Transactions</button></div></div><div id="map"></div></div>
  <div class="card ins" style="margin-bottom:12px"><span class="sub">Insights</span><p>${n(M.map_home_cells.customers_shown)} of ${n(h.customers)} customers sit in map areas with at least 5 customers; smaller areas are hidden.</p><p>Not on the map: ${n(s.place_counts.Online)} online and ${n(s.place_counts.Abroad)} abroad transactions.</p></div>
  ${chart("Spend per customer by age group", "Active customers, USD", bars(age.map(a => [a.age_group + " (" + a.customers + ")", a.avg_spend, usd(a.avg_spend)]), {hue: "money", lit: -1}),
    [`Spend is almost the same across age groups and follows income (correlation ${s.spend_income_correlation}), not age.`,
     small.length ? `Only ${small[0].customers} customers aged ${small[0].age_group} have transactions, too few to compare Gen Z with older groups.` : ""])}
  <div class="row"><div class="card"><h3>VIP profile</h3><span class="sub">${M.vip.rule}</span><p>${n(M.vip.vip_customers)} customers, median income ${usd(M.vip.vip_median_income)}, median debt ${usd(M.vip.vip_median_debt)}, median score ${M.vip.vip_median_score}.<br>${M.vip.vip_steady} have steady spending, averaging ${usd(M.vip.vip_steady_avg_spend)} each.</p></div>
  <div class="card"><h3>Credit limit candidates</h3><span class="sub">${M.limit_candidates.rule}</span><p><b>${M.limit_candidates.candidates}</b> of ${M.limit_candidates.active_with_credit_card} active credit card customers, median score ${M.limit_candidates.median_score}.</p></div></div>`;
}

function customers() {
  const c = M.customers, sc = c.score_correlation, ba = c.avg_score_by_card_count, ca = c.avg_cards_by_age_group;
  const ages = Object.keys(ca), cs = Object.keys(ba);
  return `<h2>Customers</h2><p class="lead">Who the customers are and how much they owe.</p>
  <div class="stats">${stat("Customers", n(M.headline.customers), "")}${stat("Median credit score", c.median_score, "")}${stat("Median yearly income", usd(c.median_income), "")}${stat("Median total debt", usd(c.median_debt), "")}</div>
  ${chart("Customers by region", "Regions are grouped by longitude", bars(Object.entries(c.region).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, n(v)]), {hue: "people"}),
    [`${Math.round(c.region.East / M.headline.customers * 100)}% of customers are in the East region.`])}
  ${chart("Credit score bands", "Customers per band", bars(["Poor", "Fair", "Good", "Very good"].map(k => [k, c.score_band[k], n(c.score_band[k])]), {hue: "people", lit: 2}),
    [`Credit score has almost no link to income (${sc.yearly_income.toFixed(2)}) or age (${sc.current_age.toFixed(2)}).`,
     `Number of cards has the strongest link: ${ba[cs[0]]} on average with ${cs[0]}, ${ba[cs[cs.length - 1]]} with ${cs[cs.length - 1]}.`])}
  ${chart("Average cards by age group", "Cards per customer", bars(ages.map(k => [k, ca[k], ca[k].toFixed(1)]), {hue: "people", lit: ages.length - 1}),
    [`Card count rises with age, from ${ca[ages[0]].toFixed(1)} to ${ca[ages[ages.length - 1]].toFixed(1)}.`])}
  ${chart("Debt to income", `Total debt divided by yearly income, ${n(c.dti_customers)} customers`, bars(Object.entries(c.dti_bins).map(([k, v]) => [k, v, n(v)]), {hue: "people", lit: 4}),
    [`${c.share_debt_above_income_pct}% of customers owe more than a year of income, so a fixed 40% cutoff would flag almost everyone.`])}
  ${chart("Debt concentration", "Share of all debt held by the largest borrowers", bars([["Top 10% of customers", c.debt_share_top10_pct, pct(c.debt_share_top10_pct)], ["Top 20% of customers", c.debt_share_top20_pct, pct(c.debt_share_top20_pct)]], {hue: "money", lit: 0}),
    [`The top 10% of customers hold ${pct(c.debt_share_top10_pct)} of all debt, so portfolio risk sits with a small group.`])}`;
}

function risk() {
  const e = M.errors, g = M.risk_grid, w = M.watchlist, f = M.flags, tt = e.type_counts;
  const W = {hue: "warn", lit: "above", ref: e.overall_pct};
  const rows = ["Top", "Third", "Second", "Lowest"], cols = ["Poor", "Fair", "Good", "Very good"];
  const grid = `<div class="grid"><div class="h"></div>${cols.map(c => `<div class="h">${c}</div>`).join("")}${rows.map(r => `<div class="h" style="text-align:left">${r === "Top" ? "Top quarter" : r}</div>` + cols.map(c => `<div class="${r === "Top" && (c === "Poor" || c === "Fair") ? "w" : ""}">${hide(g[r][c])}</div>`).join("")).join("")}</div>`;
  const chip = e.bad_pin_by_channel; const chipN = Object.entries(chip).find(([k]) => k.startsWith("Chip"))[1];
  const st = M.stretched_vs_errors.by_dti_tier;
  const mo = e.by_month, vals = mo.map(r => r.error_rate_pct), mx = Math.max(...vals) * 1.1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * 560 + 20).toFixed(1)},${(130 - v / mx * 110).toFixed(1)}`).join(" ");
  return `<h2>Risk</h2><p class="lead">Debt risk and payment problems.</p>
  <div class="stats">${stat("Error rate", e.overall_pct + "%", n(e.errors) + " of " + n(M.headline.transactions) + " transactions")}${stat("Insufficient balance", n(tt.insufficient_balance), Math.round(tt.insufficient_balance / e.errors * 100) + "% of all errors")}${stat("Bad PIN", n(tt.bad_pin), Math.round(chipN / tt.bad_pin * 100) + "% on chip transactions")}${stat("Watchlist", n(w.customers), pct(w.share_of_customers_pct) + " of customers")}</div>
  <div class="stats">${stat("Flagged transactions", n(f.any_flag), pct(f.any_flag / M.headline.transactions * 100) + " of all transactions")}${stat("Customers flagged", n(f.customers_flagged), "of " + n(M.headline.active_customers) + " active customers")}${stat("Over $1,000", n(f.large_over_1000), "purchases")}${stat("Two states in 15 min", n(f.different_state_within_15_min), "same card")}</div>
  ${chart("Debt to income by credit score", "Customers per cell", grid,
    [`The watchlist (red cells) is ${n(w.customers)} customers who hold ${pct(w.share_of_total_debt_pct)} of all debt.`, `Only ${w.active_customers} of them have transactions, so their payment behaviour is barely observed.`])}
  ${chart("Error rate by channel", "Share of transactions with an error. Black line = overall rate", bars(errRows(e.by_channel, "use_chip", clean), W),
    [`Online transactions fail at ${e.by_channel.find(r => r.use_chip.startsWith("Online")).error_rate_pct}%, the highest channel.`])}
  ${chart("Error rate by state", "States with at least 500 transactions. Black line = overall rate", bars(errRows(e.by_state, "merchant_state"), W),
    [`State ${e.by_state[0].merchant_state} is highest at ${e.by_state[0].error_rate_pct}%. States with fewer transactions are left out because their rates are unreliable.`])}
  ${chart("Error rate by category", "Categories with at least 1,000 transactions. Black line = overall rate", bars(errRows(e.by_category, "category", clean), W),
    [`${clean(e.by_category[0].category)} is highest at ${e.by_category[0].error_rate_pct}%.`])}
  ${chart("Error rate by month", "Share of transactions with an error", `<svg viewBox="0 0 600 150" width="100%" role="img" aria-label="Monthly error rate"><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2"/><text x="20" y="146" font-size="11" fill="var(--mute)">${mo[0].month}</text><text x="580" y="146" font-size="11" fill="var(--mute)" text-anchor="end">${mo[mo.length - 1].month}</text></svg>`,
    [`The monthly rate moves between ${Math.min(...vals)}% and ${Math.max(...vals)}% with no clear trend.`])}
  ${chart("Do indebted customers have more errors?", "Error rate by debt-to-income quarter. Black line = overall rate", bars(st.map(r => [r.dti_tier === "Top" ? "Top quarter" : r.dti_tier, r.error_rate_pct, r.error_rate_pct.toFixed(2) + "%"]), W),
    ["No. The top quarter has the lowest error rate, so debt is not driving payment errors in this data."])}
  ${chart("Credit limit and balance errors", "Insufficient balance rate on credit cards, by limit band. Black line = overall error rate", bars(M.credit_limit_errors.map(r => [r.limit_band, r.rate_pct, r.rate_pct.toFixed(2) + "%"]), W),
    ["This is a stand-in for spending beyond limit, which the data cannot measure. Limit size shows no clear pattern."])}
  <div class="card"><h3>How transactions are flagged</h3><span class="sub">Flagged by rule, not confirmed fraud</span><p>${n(f.large_over_1000)} purchases over $1,000 (99th percentile is $${f.p99_amount}).<br>${n(f.ten_times_own_median_and_500)} purchases at least 10 times the customer's own median and at least $500.<br>${n(f.different_state_within_15_min)} cases of one card used in two states within 15 minutes.<br>${n(f.any_flag)} transactions flagged in total, across ${n(f.customers_flagged)} customers.<br>To see them, open Transactions and tick Flagged only.</p></div>`;
}

function summary() {
  const h = M.headline, e = M.errors, tt = e.type_counts, w = M.watchlist, f = M.flags, lc = M.limit_candidates, v = M.vip;
  const mt = e.by_category.find(r => r.category === "Money Transfer");
  const chipN = Object.entries(e.bad_pin_by_channel).find(([k]) => k.startsWith("Chip"))[1];
  const age = M.spending.by_age_group, avg = age.reduce((t, a) => t + a.avg_spend * a.customers, 0) / age.reduce((t, a) => t + a.customers, 0);
  const small = age.find(a => !a.reliable);
  const quarter = Math.round(tt.insufficient_balance * .25);
  const item = (title, found, action, expect) => `<div class="card sum"><h3>${title}</h3><div><h4>What we found</h4><p>${found}</p></div><div><h4>What we will do</h4><p>${action}</p></div><div><h4>What we expect</h4><p>${expect}</p></div></div>`;
  return `<div class="flex"><h2>Summary</h2><button class="noprint" onclick="window.print()">Print or save as PDF</button></div>
  <p class="lead">We studied ${n(h.customers)} bank customers and ${n(h.transactions)} card payments between ${h.first_date.slice(0, 7)} and ${h.last_date.slice(0, 7)}. Only ${h.active_customers} customers have payment records, so the findings about payments describe those ${h.active_customers}. Each section below goes from what we found, to what we should do, to what we expect to change.</p>
  <div class="stats">${stat("Payments that fail", e.overall_pct + "%", n(e.errors) + " of " + n(h.transactions) + " payments")}${stat("Customers to review for debt", n(w.customers), "of " + n(h.customers) + " customers")}${stat("Payments flagged for review", n(f.any_flag), "across " + n(f.customers_flagged) + " customers")}${stat("Customers for a credit offer", n(lc.candidates), "good score, little credit use")}</div>
  <h2 class="gap">Fewer failed payments</h2>
  ${item("Low balance causes most failed payments",
    `${e.overall_pct}% of card payments fail (${n(e.errors)} payments). ${Math.round(tt.insufficient_balance / e.errors * 100)}% of those fail because the account does not have enough money (${n(tt.insufficient_balance)} payments).`,
    "Send customers a low-balance alert before a payment is likely to fail. Owner: Digital team.",
    `Fewer failed payments and fewer complaints. Example target: if alerts stop 1 in 4 of these failures, about ${n(quarter)} fewer payments fail, which is ${Math.round(quarter / e.errors * 100)}% of all failures. We check the failure rate again after three months.`)}
  ${item("Money transfers fail more often than other payments",
    `Money transfer ranks number ${M.spending.top_categories.findIndex(c => c.category === "Money Transfer") + 1} for spending, but ${mt.error_rate_pct}% of its ${n(mt.transactions)} payments fail, compared with ${e.overall_pct}% for all payments.`,
    "Ask the payments team to find out why money transfers fail and fix the most common cause. Owner: Payments team.",
    `If money transfers failed as rarely as other payments, about ${n(Math.round(mt.transactions * (mt.error_rate_pct - e.overall_pct) / 100))} fewer payments would fail. We track this category's failure rate every month.`)}
  ${item("Wrong PIN entries are rare but worth reducing",
    `${n(tt.bad_pin)} payments failed because of a wrong PIN. ${Math.round(chipN / tt.bad_pin * 100)}% of them were chip payments.`,
    "Show a PIN reminder and an easy reset option in the app after a failed PIN attempt. Owner: Digital team.",
    `Fewer customers stuck at checkout. Example target: halve wrong-PIN failures, from ${n(tt.bad_pin)} to about ${n(Math.round(tt.bad_pin / 2))}.`)}
  <h2 class="gap">Lower credit risk</h2>
  ${item("A small group carries high debt",
    `${n(w.customers)} customers (${pct(w.share_of_customers_pct)} of all customers) have debt that is high compared with their yearly income, and a low credit score. Together they owe ${pct(w.share_of_total_debt_pct)} of all debt. Only ${w.active_customers} of them have card payments, so we cannot yet see how they pay.`,
    "Review these customers' credit limits and offer a payment-support check-in. Do not raise their limits automatically. Owner: Credit risk team.",
    `The risk team can focus on ${n(w.customers)} customers instead of all ${n(h.customers)}. We track how many customers are on the list, and how much debt they hold, every quarter.`)}
  ${item("Some payments look unusual",
    `${n(f.any_flag)} payments (${pct(f.any_flag / h.transactions * 100)} of all) were flagged by simple rules, across ${n(f.customers_flagged)} customers. ${n(f.large_over_1000)} were over $1,000, ${n(f.ten_times_own_median_and_500)} were far above the customer's usual spending, and ${n(f.different_state_within_15_min)} were one card used in two states within 15 minutes. A flag is not proof of fraud.`,
    `Have the fraud team check the ${n(f.different_state_within_15_min)} two-state cases first, then the largest payments, and record which ones were real fraud. Owner: Fraud team.`,
    `Review time goes to ${n(f.any_flag)} payments instead of ${n(h.transactions)}. The recorded results give us real fraud examples, so the rules can be improved.`)}
  <h2 class="gap">Grow revenue</h2>
  ${item("Good customers use their credit cards little",
    `${n(lc.candidates)} of ${n(lc.active_with_credit_card)} customers with a credit card have a good credit score (670 or more) but put only about a third or less of their purchases on credit.`,
    "Offer these customers a higher credit limit or a card promotion, with the risk team approving each offer. Owner: Marketing with Credit risk.",
    `More spending on credit cards from customers who manage credit well. We track the share of their purchases made on credit, which is now ${Math.round(lc.low_use_cutoff_pct)}% or less.`)}
  ${item("Our top customers spend more and should be kept",
    `${n(v.vip_customers)} customers have the most money left after paying debt. ${n(v.vip_steady)} of them spend steadily and average ${usd(v.vip_steady_avg_spend)} each, compared with ${usd(avg)} for all customers with payments.`,
    "Give them a priority service line and rewards in the categories where they spend most. Owner: Marketing and the relationship team.",
    `Keep the customers who spend about ${Math.round((v.vip_steady_avg_spend / avg - 1) * 100)}% more than average. We track how many of these ${n(v.vip_steady)} stay active and keep spending.`)}
  <div class="card"><h3>What we cannot say yet</h3>
    <p>${small ? `Only ${small.customers} customers aged ${small.age_group} have card payments, so we cannot compare young and older customers.` : ""}</p>
    <p>Each customer has one credit score, one income and one debt figure, so we cannot see who is improving or struggling over time.</p>
    <p>The data has no confirmed fraud and no account balances, so flagged payments are a starting point, not proof.</p>
    <p>Targets above are examples to aim for, not predictions. The data cannot prove cause and effect. More data is needed before decisions on these points.</p></div>`;
}

let tx = null, page = 0;
function transactions() {
  return `<h2>Transactions</h2><p class="lead">Choose a customer ID to see their payments. Tick Flagged only to see payments the rules marked for review. No names or card numbers are stored.</p>
  <div class="filters"><label>Customer <select id="f-id">${INDEX.map(c => `<option value="${c.id}">${c.id}${c.flagged ? " · " + c.flagged + " flagged" : ""}</option>`).join("")}</select></label>
  <label>Category <select id="f-cat"></select></label><label>Card <select id="f-card"></select></label><label><input type="checkbox" id="f-err"> Errors only</label> <label><input type="checkbox" id="f-flag"> Flagged only</label></div>
  <div class="card"><div class="sub" id="t-sum"></div><div class="tw"><table><thead><tr><th>Date</th><th>Category</th><th>Location</th><th>Card</th><th>Channel</th><th>Status</th><th>Flag</th><th class="n">Amount</th></tr></thead><tbody id="t-body"></tbody></table></div>
  <div class="flex pg" style="margin-top:10px"><span class="sub" id="t-pg"></span><span><button id="t-prev">Previous</button> <button id="t-next">Next</button></span></div></div>`;
}
async function loadCustomer() {
  tx = (await (await fetch(`data/tx/${$("f-id").value}.json?v=4`)).json()).rows; page = 0;
  const opts = (id, vals, all) => $(id).innerHTML = `<option value="">${all}</option>` + [...new Set(vals)].sort().map(v => `<option>${v}</option>`).join("");
  opts("f-cat", tx.map(r => r[1]), "All categories"); opts("f-card", tx.map(r => r[3]), "All cards"); drawTable();
}
function drawTable() {
  const cat = $("f-cat").value, card = $("f-card").value, only = $("f-err").checked, flagged = $("f-flag").checked;
  const rows = tx.filter(r => (!cat || r[1] === cat) && (!card || r[3] === card) && (!only || r[5]) && (!flagged || r[7]));
  const pages = Math.max(Math.ceil(rows.length / 25), 1); page = Math.min(page, pages - 1);
  $("t-sum").textContent = `${n(tx.length)} transactions, ${n(tx.filter(r => r[5]).length)} with errors, ${n(tx.filter(r => r[7]).length)} flagged. Showing ${n(rows.length)} after filters, newest first.`;
  $("t-body").innerHTML = rows.slice(page * 25, page * 25 + 25).map(r => `<tr><td>${r[0]}</td><td>${clean(r[1])}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td class="${r[5] ? "err" : ""}">${r[5] || "OK"}</td><td>${r[7] ? `<span class="chip">${r[7]}</span>` : ""}</td><td class="n">${r[6] < 0 ? "−$" + Math.abs(r[6]).toFixed(2) : "$" + r[6].toFixed(2)}</td></tr>`).join("");
  $("t-pg").textContent = `Page ${page + 1} of ${pages}`;
  $("t-prev").disabled = page === 0; $("t-next").disabled = page >= pages - 1;
}
function wireTransactions() {
  $("f-id").onchange = loadCustomer;
  ["f-cat", "f-card", "f-err", "f-flag"].forEach(id => $(id).onchange = () => { page = 0; drawTable(); });
  $("t-prev").onclick = () => { page--; drawTable(); }; $("t-next").onclick = () => { page++; drawTable(); };
  loadCustomer();
}

function method() {
  const h = M.headline;
  const rows = [["Card numbers, CVV, street address, exact coordinates, birth date", "Removed before any analysis", "All rows"],
    ["Customer latitude", "Excel turned some into dates; rebuilt as estimates, accurate to about half a degree", "45 customers"],
    ["Yearly income of $1,000 or less", "Treated as missing, so it cannot distort debt to income", "8 customers"],
    ["Per-capita income of $0", "Treated as missing", "15 customers"],
    ["Refunds (negative amounts)", "Left out of spending totals", "5.2% of transactions"],
    ["Card expiry date", "Not used: about 70% of transactions happen after it", "All cards"],
    ["Small groups", "Hidden everywhere", "Under 5 customers"]];
  const defs = [["Debt to income", "Total debt divided by yearly income, grouped into quarters"], ["Credit score bands", "Poor under 580, fair 580 to 669, good 670 to 739, very good 740 and over"],
    ["Watchlist", "Top quarter by debt to income with a poor or fair score"], ["VIP", M.vip.rule], ["Active customer", `At least one transaction: ${h.active_customers} of ${n(h.customers)}`],
    ["Regions", "West, Central and East, grouped by customer longitude"]];
  const limits = ["Only 303 customers have transactions, so spending and error results describe them.", "Each customer has one score, one income and one debt figure, so trends over time and income growth cannot be measured.",
    "There are no fraud labels, balances or overdue amounts. Unusual transactions are flags, and the credit limit view is a stand-in.", "Nothing here shows cause and effect."];
  return `<h2>Method</h2><p class="lead">How the data was prepared and what it can and cannot show.</p>
  <div class="card" style="margin-bottom:12px"><h3>Data handling</h3><div class="tw"><table><thead><tr><th>Item</th><th>What was done</th><th>Affected</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</tbody></table></div></div>
  <div class="card" style="margin-bottom:12px"><h3>Definitions</h3><table class="def"><tbody>${defs.map(d => `<tr><td>${d[0]}</td><td>${d[1]}</td></tr>`).join("")}</tbody></table></div>
  <div class="card"><h3>Limits</h3>${limits.map(l => `<p>${l}</p>`).join("")}</div>`;
}

// ---------- map
const FIPS = {"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
function drawMap() {
  const svg = d3.select("#map").append("svg").attr("viewBox", "0 0 900 540").attr("width", "100%").attr("role", "img").attr("aria-label", "Bubble map of the United States");
  const proj = d3.geoAlbersUsa().scale(1100).translate([450, 270]), path = d3.geoPath(proj);
  const txs = Object.fromEntries(M.spending.states.map(s => [s.state, s.transactions]));
  d3.json("https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json").then(us => {
    const feats = topojson.feature(us, us.objects.states).features;
    svg.append("g").selectAll("path").data(feats).join("path").attr("d", path).style("fill", "var(--track)").style("stroke", "var(--card)");
    const cen = feats.map(f => ({code: FIPS[String(f.id).padStart(2, "0")], xy: path.centroid(f)})).filter(d => txs[d.code] && !isNaN(d.xy[0]));
    const g = svg.append("g");
    const show = k => {
      $("m1").setAttribute("aria-pressed", k === "cards"); $("m2").setAttribute("aria-pressed", k === "tx");
      $("mapsub").textContent = k === "cards" ? "Bubble size is cards held by customers in each 1 degree area. Areas under 5 customers are hidden. Hover or tap a bubble for the number." : "Bubble size is card purchases at merchants in each state, refunds excluded. Hover or tap a bubble for the number.";
      const pts = (k === "cards" ? M.map_home_cells.cells.map(c => ({xy: proj([c.lon_cell, c.lat_cell]), v: c.cards, big: n(c.cards) + " cards", small: n(c.customers) + " customers in this area"})).filter(d => d.xy)
        : cen.map(d => ({xy: d.xy, v: txs[d.code], big: n(txs[d.code]) + " purchases", small: "Merchants in " + d.code}))).sort((a, b) => b.v - a.v);
      const r = d3.scaleSqrt().domain([0, d3.max(pts, d => d.v)]).range([0, k === "cards" ? 24 : 34]);
      g.selectAll("*").remove();
      g.selectAll("circle").data(pts).join("circle").attr("class", "bub").attr("cx", d => d.xy[0]).attr("cy", d => d.xy[1]).attr("r", d => r(d.v))
        .style("fill", "var(--accent)").attr("fill-opacity", .45).style("stroke", "var(--accent)").attr("stroke-width", 1.2)
        .on("pointerenter", (e, d) => showTip(e, d.big, d.small)).on("pointermove", (e, d) => showTip(e, d.big, d.small)).on("pointerleave", hideTip);
      g.selectAll("text").data(pts.slice(0, 3)).join("text").attr("x", d => d.xy[0]).attr("y", d => d.xy[1] + 4).attr("text-anchor", "middle").attr("font-size", 13).attr("font-weight", 700).style("fill", "var(--ink)").style("pointer-events", "none").text(d => n(d.v));
    };
    show("cards"); $("m1").onclick = () => show("cards"); $("m2").onclick = () => show("tx");
  }).catch(() => $("map").textContent = "The map outline could not load. Check your internet connection.");
}

// ---------- start
function render() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "summary";
  $("nav").innerHTML = VIEWS.map(x => `<a href="#${x}" ${x === v ? 'aria-current="page"' : ""}>${TITLES[x]}</a>`).join("");
  $("view").innerHTML = {summary, marketing, customers, risk, transactions, method}[v]();
  document.title = TITLES[v] + " · Aurora Bank analytics";
  if (v === "marketing") drawMap(); if (v === "transactions") wireTransactions();
}
Promise.all([fetch("data/metrics.json?v=4").then(r => r.json()), fetch("data/customers_index.json?v=4").then(r => r.json())])
  .then(([m, i]) => { M = m; INDEX = i; render(); addEventListener("hashchange", render); })
  .catch(() => $("view").textContent = "Could not load the data files. Open this page through a web server, not directly from the folder.");
