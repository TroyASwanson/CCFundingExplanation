#!/usr/bin/env python3
"""Check the site's data files. Uses only the Python standard library.

Usage:  python scripts/check-data.py

Checks:
  1. Every district's revenue sources add up to its total, and the districts add up
     to ICCB's statewide totals (Tables IV-11, IV-7, IV-2, IV-1).
  2. All 39 districts appear in every district file and in the map boundaries.
  3. The squares for the state and for every district add up to exactly 100.
  4. The FY2027 formula figures agree with each other.
  5. Every ICCB figure in data/sources.json matches what the data files say.
  6. Every figure names a source that exists, and every source has a link or is
     marked as still needed.
  7. The funding ramp reaches its targets in the years ramp.html says, and the figures
     in its text match data/ramp.json.
Exits with status 1 if anything fails.
"""
import csv
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
problems = []
notes = []


def check(ok, msg):
    if not ok:
        problems.append(msg)


def load_csv(name):
    with open(os.path.join(DATA, name), newline="") as f:
        rows = list(csv.DictReader(f))
    body = [r for r in rows if r["district_no"].isdigit()]
    extra = [r for r in rows if not r["district_no"].isdigit()]
    return body, (extra[0] if extra else None)


def load_json(name):
    with open(os.path.join(DATA, name)) as f:
        return json.load(f)


def f(v):
    return float(v) if v not in ("", None) else 0.0


# ---------------------------------------------------------------- squares
GROUPS = ["property_taxes", "tuition_and_fees", "state", "replacement_tax", "federal_and_other"]


def groups(r):
    """The five square groups from a Table IV-11 row (site plan, section 5)."""
    return {
        "property_taxes": f(r["local_taxes"]),
        "tuition_and_fees": f(r["tuition"]) + f(r["fees"]),
        "state": f(r["iccb_grants"]),
        "replacement_tax": f(r["cpprt"]),
        "federal_and_other": f(r["federal"]) + f(r["other_state"]) + f(r["other"]),
    }


def squares(values):
    """Round shares to whole squares that add up to exactly 100 (largest remainder).

    Negative amounts (one district reports negative fees) are counted as zero squares.
    """
    vals = {k: max(v, 0) for k, v in values.items()}
    total = sum(vals.values())
    raw = {k: v / total * 100 for k, v in vals.items()}
    out = {k: int(v) for k, v in raw.items()}
    short = 100 - sum(out.values())
    for k in sorted(raw, key=lambda k: raw[k] - out[k], reverse=True)[:short]:
        out[k] += 1
    return [out[k] for k in GROUPS]


# ---------------------------------------------------------------- load
revenue, rev_total = load_csv("revenue.csv")
grants, grants_total = load_csv("state-grants.csv")
tuition, tuition_avg = load_csv("tuition.csv")
trend, trend_total = load_csv("grants-trend.csv")
fte, fte_total = load_csv("enrollment.csv")
districts, _ = load_csv("districts.csv")
with open(os.path.join(DATA, "staff.csv"), newline="") as fh:
    staff = {r["category"]: r for r in csv.DictReader(fh)}
formula = load_json("formula.json")
history = load_json("history.json")
sources = load_json("sources.json")
geo = load_json("districts-geo.json")

REV_KEYS = ["local_taxes", "tuition", "fees", "iccb_grants", "cpprt", "other_state", "federal", "other"]
GRANT_KEYS = ["base_operating", "small_college", "equalization", "city_colleges_add_on", "veterans", "performance"]

# ---------------------------------------------------------------- 1. sums
for r in revenue:
    s = sum(f(r[k]) for k in REV_KEYS)
    check(abs(s - f(r["total"])) < 1, f"revenue.csv: {r['district']} sources add to {s:,.2f}, total says {r['total']}")
for k in REV_KEYS + ["total"]:
    s = sum(f(r[k]) for r in revenue)
    check(abs(s - f(rev_total[k])) < 1, f"revenue.csv: districts' {k} add to {s:,.2f}, ICCB total says {rev_total[k]}")
for r in grants:
    s = sum(f(r[k]) for k in GRANT_KEYS)
    check(abs(s - f(r["total"])) < 1, f"state-grants.csv: {r['district']} grants add to {s:,.2f}, total says {r['total']}")
for k in GRANT_KEYS + ["total"]:
    s = sum(f(r[k]) for r in grants)
    check(abs(s - f(grants_total[k])) < 1, f"state-grants.csv: districts' {k} add to {s:,.2f}, ICCB total says {grants_total[k]}")
for name, rows, tot in (("grants-trend.csv", trend, trend_total), ("enrollment.csv", fte, fte_total)):
    for k in [c for c in tot if c.startswith("fy")]:
        s = sum(f(r[k]) for r in rows)
        check(abs(s - f(tot[k])) < 1, f"{name}: districts' {k} add to {s:,.2f}, ICCB total says {tot[k]}")
avg = sum(f(r["tuition_and_fees_per_credit_hour"]) for r in tuition) / len(tuition)
check(abs(avg - f(tuition_avg["tuition_and_fees_per_credit_hour"])) < 0.01, "tuition.csv: average rate does not match ICCB")
for k, r in staff.items():
    check(int(r["full_time_headcount"]) + int(r["part_time_headcount"]) == int(r["total_headcount"]),
          f"staff.csv: {k} full-time + part-time != total")

# ---------------------------------------------------------------- 2. districts
ids = {r["district_no"] for r in districts}
check(len(ids) == 39, f"districts.csv has {len(ids)} districts, expected 39")
for name, rows in (("revenue.csv", revenue), ("state-grants.csv", grants), ("tuition.csv", tuition),
                   ("grants-trend.csv", trend), ("enrollment.csv", fte)):
    got = {r["district_no"] for r in rows}
    check(got == ids, f"{name}: districts differ from districts.csv: {sorted(got ^ ids)}")
check(set(geo["districts"]) == ids, f"districts-geo.json: districts differ: {sorted(set(geo['districts']) ^ ids)}")
negatives = [(r["district"], k) for r in revenue for k in REV_KEYS if f(r[k]) < 0]
if negatives:
    notes.append(f"Negative amounts in revenue.csv, as reported by ICCB: {negatives}")

# ---------------------------------------------------------------- 3. squares
state_squares = squares(groups(rev_total))
check(sum(state_squares) == 100, "statewide squares do not add to 100")
for r in revenue:
    check(sum(squares(groups(r))) == 100, f"{r['district']}: squares do not add to 100")

# ---------------------------------------------------------------- 4. formula
ra = formula["rate_adjustment"]
check(ra["full_funding_amount"] - ra["base_operating_appropriation"] == ra["necessary_rate_adjustment"],
      "formula.json: full amount minus appropriation does not equal the gap")
check(round((1 - ra["base_operating_appropriation"] / ra["full_funding_amount"]) * 100, 2) == ra["per_hour_deduction_percent"],
      "formula.json: rate cut does not match appropriation / full amount")
check(ra["base_operating_appropriation"] == formula["appropriation_summary"]["unrestricted"]["base_operating"],
      "formula.json: Table 7 appropriation differs from the Appropriation Summary")
u = formula["appropriation_summary"]["unrestricted"]
check(sum(v for k, v in u.items() if k != "subtotal") == u["subtotal"], "formula.json: unrestricted grants do not add to subtotal")
a = formula["appropriation_summary"]
check(u["subtotal"] + a["restricted"]["subtotal"] == a["total_state_general_funds"], "formula.json: general funds do not add up")
lt = formula["local_tax_deduction"]
check(lt["fy2025_local_tax_revenue_ed_om"] - lt["less_public_service_revenue"] == lt["fy2025_local_tax_revenue_for_instruction"],
      "formula.json: Table 5 subtraction does not match")
check(round(lt["fy2025_local_tax_revenue_for_instruction"] / lt["fy2025_unrestricted_funded_hours"], 2) == lt["per_credit_hour"],
      "formula.json: Table 5 per-hour deduction does not match")
eq = formula["equalization_threshold"]
check(round(eq["statewide_threshold"] * eq["proration"]) == eq["prorated_threshold"], "formula.json: prorated threshold does not match")

# FY2027 formula by district (formula-districts.csv, typed in from Technical Appendix Tables 12, 13 and 15)
fd, fd_total = load_csv("formula-districts.csv")
FD_KEYS = ["funded_credit_hours", "base_formula", "base_actual", "equalization_formula", "equalization_actual"]
check({r["district_no"] for r in fd} == ids, "formula-districts.csv: districts differ from districts.csv")
for k in FD_KEYS:
    s = sum(f(r[k]) for r in fd)
    check(abs(s - f(fd_total[k])) < 1, f"formula-districts.csv: districts' {k} add to {s:,.2f}, total row says {fd_total[k]}")
check(abs(f(fd_total["funded_credit_hours"]) - lt["fy2025_unrestricted_funded_hours"]) < 1,
      "formula-districts.csv: funded hours differ from Table 5")
check(f(fd_total["base_actual"]) == ra["base_operating_appropriation"], "formula-districts.csv: base allocations differ from Table 7")
# Hours times the full Table 6 rates, which ICCB rounds to the cent, so allow 0.01%
check(abs(f(fd_total["base_formula"]) - ra["full_funding_amount"]) / ra["full_funding_amount"] < 0.0001,
      "formula-districts.csv: base formula total is not within 0.01% of Table 7")
ef = formula["equalization_full_funding"]
check(f(fd_total["equalization_formula"]) == ef["full_equalization_grants"], "formula-districts.csv: full equalization differs from Table 15")
check(f(fd_total["equalization_actual"]) == ef["total_equalization_appropriated"], "formula-districts.csv: equalization grants differ from Table 15")
for r in fd:
    check(f(r["base_actual"]) <= f(r["base_formula"]), f"formula-districts.csv: {r['district']} gets more than the formula")

# ---------------------------------------------------------------- 5. figures
by_no = {r["district_no"]: r for r in revenue}
T = rev_total


def share(r, *keys):
    return sum(f(r[k]) for k in keys) / f(r["total"]) * 100


def largest_counts():
    counts = {"local": 0, "tuition": 0, "state": 0}
    for r in revenue:
        g = {"local": f(r["local_taxes"]), "tuition": f(r["tuition"]) + f(r["fees"]), "state": f(r["iccb_grants"])}
        counts[max(g, key=g.get)] += 1
    return counts


local_shares = {r["district"]: share(r, "local_taxes") for r in revenue}
rates = {r["district"]: f(r["tuition_and_fees_per_credit_hour"]) for r in tuition}
G = grants_total
E = formula["equalization_threshold"]
AS = formula["appropriation_summary"]
CH = by_no["508"]

computed = {
    "formula_full_amount": ra["full_funding_amount"],
    "base_operating_appropriation_fy2027": ra["base_operating_appropriation"],
    "formula_funded_share": ra["base_operating_appropriation"] / ra["full_funding_amount"] * 100,
    "formula_gap": ra["necessary_rate_adjustment"],
    "rate_cut": ra["per_hour_deduction_percent"],
    "total_operating_revenue": f(T["total"]),
    "share_local_taxes": share(T, "local_taxes"),
    "share_tuition_fees": share(T, "tuition", "fees"),
    "share_iccb_grants": share(T, "iccb_grants"),
    "share_three_main": share(T, "local_taxes", "tuition", "fees", "iccb_grants"),
    "share_cpprt": share(T, "cpprt"),
    "share_other": share(T, "other"),
    "share_other_state": share(T, "other_state"),
    "share_federal": share(T, "federal"),
    "amount_local_taxes": f(T["local_taxes"]),
    "districts_local_largest": largest_counts()["local"],
    "local_share_min": min(local_shares.values()),
    "local_share_max": max(local_shares.values()),
    "local_share_chicago": share(CH, "local_taxes"),
    "statewide_eav": E["eav_lesser_of_2025_or_two_year_average"],
    "statewide_tax_rate_per_100": E["statewide_weighted_average_tax_rate"] * 100,
    "amount_tuition_fees": f(T["tuition"]) + f(T["fees"]),
    "districts_tuition_largest": largest_counts()["tuition"],
    "tuition_rate_average": f(tuition_avg["tuition_and_fees_per_credit_hour"]),
    "tuition_rate_min": min(rates.values()),
    "tuition_rate_max": max(rates.values()),
    "tuition_30_hours": f(tuition_avg["tuition_and_fees_per_credit_hour"]) * 30,
    "amount_iccb_grants": f(T["iccb_grants"]),
    "fy2027_unrestricted": AS["unrestricted"]["subtotal"],
    "fy2027_restricted": AS["restricted"]["subtotal"],
    "fy2027_general_funds": AS["total_state_general_funds"],
    "grants_fy2015": f(trend_total["fy2015"]),
    "grants_fy2016": f(trend_total["fy2016"]),
    "grants_fy2025": f(trend_total["fy2025"]),
    "grants_change_fy2015_fy2025": (f(trend_total["fy2025"]) / f(trend_total["fy2015"]) - 1) * 100,
    "base_operating_fy2025": f(G["base_operating"]),
    "base_share_of_grants": f(G["base_operating"]) / f(G["total"]) * 100,
    "local_tax_deduction": formula["local_tax_deduction"]["per_credit_hour"],
    "fte_fy2011": f(fte_total["fy2011"]),
    "fte_fy2025": f(fte_total["fy2025"]),
    "fte_fy2022": f(fte_total["fy2022"]),
    "fte_change": (f(fte_total["fy2025"]) / f(fte_total["fy2011"]) - 1) * 100,
    "fte_recovery": (f(fte_total["fy2025"]) / f(fte_total["fy2022"]) - 1) * 100,
    "equalization_fy2025": f(G["equalization"]),
    "equalization_districts": sum(f(r["equalization"]) > 0 for r in grants),
    "equalization_minimum_districts": sum(f(r["equalization"]) == E["minimum_grant"] for r in grants),
    "equalization_threshold": E["statewide_threshold"],
    "equalization_threshold_prorated": E["prorated_threshold"],
    "equalization_proration": E["proration"] * 100,
    "equalization_fy2027": AS["unrestricted"]["equalization"],
    "equalization_full_fy2027": formula["equalization_full_funding"]["full_equalization_grants"],
    "equalization_funded_share": AS["unrestricted"]["equalization"] / formula["equalization_full_funding"]["full_equalization_grants"] * 100,
    "equalization_gap_fy2027": formula["equalization_full_funding"]["full_equalization_grants"] - AS["unrestricted"]["equalization"],
    "city_colleges_grant_fy2025": f(G["city_colleges_add_on"]),
    "veterans_fy2025": f(G["veterans"]),
    "small_college_fy2025": f(G["small_college"]),
    "small_college_districts": sum(f(r["small_college"]) > 0 for r in grants),
    "small_college_base_fy2025": min(f(r["small_college"]) for r in grants if f(r["small_college"]) > 0),
    "small_college_double_fy2025": max(f(r["small_college"]) for r in grants),
    "performance_fy2025": f(G["performance"]),
    "other_grants_combined": sum(f(G[k]) for k in ("city_colleges_add_on", "veterans", "small_college", "performance")),
    "city_colleges_grant_fy2027": AS["unrestricted"]["city_colleges_of_chicago"],
    "veterans_fy2027": AS["restricted"]["veterans"],
    "small_college_fy2027": AS["unrestricted"]["small_college"],
    "performance_fy2027": AS["unrestricted"]["performance_based_funding"],
    "cte_fy2027": AS["restricted"]["career_and_technical_education"],
    "amount_cpprt": f(T["cpprt"]),
    "amount_other": f(T["other"]),
    "amount_other_state": f(T["other_state"]),
    "amount_federal": f(T["federal"]),
    "squares_statewide": state_squares,
    "chicago_total": f(CH["total"]),
    "chicago_share_tuition_fees": share(CH, "tuition", "fees"),
    "chicago_share_iccb": share(CH, "iccb_grants"),
    "faculty_full_time": int(staff["faculty"]["full_time_headcount"]),
    "faculty_part_time": int(staff["faculty"]["part_time_headcount"]),
    "faculty_part_time_share": int(staff["faculty"]["part_time_headcount"]) / int(staff["faculty"]["total_headcount"]) * 100,
    "administrators": int(staff["administrators"]["total_headcount"]),
    "other_professional": int(staff["other_professional"]["total_headcount"]),
    "classified": int(staff["classified"]["total_headcount"]),
    # Figures from non-ICCB reports: checked against data/history.json, not recomputed.
    "history_state_share": [history["revenue_shares"]["years"][y]["state"] for y in ("2002", "2019")],
    "history_tuition_share": [history["revenue_shares"]["years"][y]["tuition_and_fees"] for y in ("2002", "2019")],
    "history_local_share": [history["revenue_shares"]["years"][y]["local_property_taxes"] for y in ("2002", "2019")],
    "history_appropriation_real": [history["state_appropriations_inflation_adjusted"][k] for k in ("fy2004", "fy2023")],
    "history_shortfall": [history["base_operating_shortfall"][k] for k in ("fy2010", "fy2021")],
    "history_equalization_underfunding": history["equalization_average_annual_underfunding"]["approximate"],
    "history_tuition": [history["tuition_and_fees_average_in_district"][k] for k in ("2004", "2020")],
    "history_tuition_change": history["tuition_and_fees_average_in_district"]["percent_increase_after_inflation"],
    "history_fy2002_appropriation": history["fy2002_appropriation"]["community_colleges_total"],
    "history_chicago_equalization": history["city_colleges_equalization"]["fy2002_more_than"],
}


def places(v):
    s = repr(v)
    return len(s.split(".")[1]) if "." in s else 0


def matches(stored, value):
    if isinstance(stored, list):
        return isinstance(value, list) and len(stored) == len(value) and all(matches(a, b) for a, b in zip(stored, value))
    return round(value, places(stored)) == stored


source_ids = {s["id"] for s in sources["sources"]}
seen = set()
for fig in sources["figures"]:
    fid = fig["id"]
    check(fid not in seen, f"sources.json: figure {fid} listed twice")
    seen.add(fid)
    check(fig["source"] in source_ids, f"sources.json: figure {fid} names unknown source {fig['source']}")
    if fid not in computed:
        problems.append(f"sources.json: no check written for figure {fid}")
        continue
    check(matches(fig["value"], computed[fid]),
          f"sources.json: {fid} is {fig['value']}, data files give {computed[fid]}")
for fid in set(computed) - seen:
    problems.append(f"check-data.py computes {fid}, which is not in sources.json")

# ---------------------------------------------------------------- 6. sources
needed = []
for s in sources["sources"]:
    if not s.get("url"):
        check(bool(s.get("needed")), f"sources.json: source {s['id']} has no link and is not marked as needed")
        needed.append(s["id"])
    if s.get("raw"):
        check(os.path.exists(os.path.join(ROOT, s["raw"])), f"sources.json: raw file {s['raw']} is missing")
unverified = [k for k, v in history.items() if isinstance(v, dict) and v.get("verified") is False]

# ---------------------------------------------------------------- 7. funding ramp (ramp.html)
ramp = load_json("ramp.json")
rb, req, rdc, rdv = (ramp[k] for k in ("base_operating", "equalization", "dual_credit", "developmental"))
first = ramp["start_year"]
check(round(ra["base_operating_appropriation"] / 1e6, 1) == rb["now"], "ramp.json: base operating differs from formula.json")
check(round(ra["full_funding_amount"] / 1e6, 1) == rb["full"], "ramp.json: full base operating formula differs from formula.json")
check(round(u["equalization"] / 1e6, 1) == req["now"], "ramp.json: equalization differs from formula.json")
iccb_gap = round(ramp["goal_share"] * ef["full_equalization_grants"] / 1e6 - u["equalization"] / 1e6, 1)
if abs(iccb_gap - req["gap"]) > 0.05:
    notes.append(f"ramp.json uses an equalization gap of ${req['gap']} million; ICCB's FY2027 Table 15 gives ${iccb_gap} million.")
base, target, base_by_year = rb["now"], rb["full"] * ramp["goal_share"], {}
for y in range(first + 1, rb["target_year"] + 1):
    steps = sum(d["gap"] / (d["target_year"] - first) for d in (req, rdc, rdv) if y <= d["target_year"])
    base_by_year[y] = base = min(target, base + ramp["annual_increase"] - steps)
check(abs(base - target) < 0.01, "ramp.json: base operating does not reach its target by its target year")
check(base_by_year[rb["target_year"] - 1] < target - 0.01, "ramp.json: base operating reaches its target before its target year")


def step_amount(d):
    return d["gap"] / (d["target_year"] - first)


def mil(v):
    return f"${v:.1f} million"


ramp_text = {
    "base_left": f"${rb['full'] - target:.0f} million",
    "base_first": mil(base_by_year[first + 1] - rb["now"]),
    "eq_gap": mil(req["gap"]), "eq_step": mil(step_amount(req)),
    "dual_step": mil(step_amount(rdc)), "dev_step": mil(step_amount(rdv)),
    "total_gain": f"${target - rb['now'] + req['gap'] + rdc['gap'] + rdv['gap']:.0f} million",
}
with open(os.path.join(ROOT, "ramp.html"), encoding="utf-8") as fh:
    ramp_figs = re.findall(r'data-fig="([^"]+)">([^<]*)<', fh.read())
check(len(ramp_figs) > 0, "ramp.html: no data-fig figures found")
for key, shown in ramp_figs:
    want = f"{base_by_year[int(key[6:])] / rb['full'] * 100:.0f}¢" if key.startswith("cents_") else ramp_text.get(key)
    check(shown == want, f"ramp.html: {key} says {shown}, ramp.json gives {want}")

# ---------------------------------------------------------------- report
print(f"Checked {len(revenue)} districts, {len(sources['figures'])} figures, {len(sources['sources'])} sources.")
print("Statewide squares (property taxes, tuition and fees, state, replacement tax, federal and other):", state_squares)
for n in notes:
    print("Note:", n)
if needed:
    print(f"Still needed: links for {len(needed)} sources ({', '.join(needed)}).")
if unverified:
    print(f"Not yet verified against the report: {len(unverified)} entries in history.json.")
if problems:
    print(f"\n{len(problems)} problem(s):")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("All data checks passed.")
