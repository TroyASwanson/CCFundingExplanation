#!/usr/bin/env python3
"""Rebuild the site's CSV data files from the original ICCB spreadsheets in data/raw/.

Usage:  pip install openpyxl
        python scripts/build-data.py

Each ICCB table is read by the column headings shown in the comments below. If ICCB
changes a table's layout, the script stops with an error instead of guessing.
Statewide totals are taken from each table's own TOTAL row, so the data check
(scripts/check-data.py) can confirm that the districts add up to ICCB's totals.

FY2027 formula figures come from a PDF and are kept by hand in data/formula.json.
"""
import csv
import os
import sys

import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "data")

FILES = {
    "revenue": "ICCB-FY2025-operating-revenues-by-source.xlsx",        # Table IV-11, FY2025
    "grants": "ICCB-FY2025-operating-grants-by-type.xlsx",             # Table IV-7, FY2025
    "tuition": "ICCB-FY2025-tuition-and-fee-rates.xlsx",               # Table IV-8, FY2025
    "trend": "ICCB-FY15-FY25-operating-grants-appropriated.xlsx",      # Table IV-2, FY2015-FY2025
    "fte": "ICCB-FY12-FY25-annual-FTE.xlsx",                           # Table IV-1, FY2012-FY2025 (2026 Data Book)
    "fte_fy2011": "ICCB-FY11-FY24-annual-FTE.xlsx",                    # Table IV-1, FY2011-FY2024 (2025 Data Book), for FY2011 only
    "staff": [
        ("faculty", "Table II-1", "ICCB-Fall2023-II-1-faculty.xlsx"),
        ("administrators", "Table II-2", "ICCB-Fall2023-II-2-administrators.xlsx"),
        ("other_professional", "Table II-3", "ICCB-Fall2023-II-3-other-professional.xlsx"),
        ("classified", "Table II-4", "ICCB-Fall2023-II-4-classified.xlsx"),
    ],
}


def fail(msg):
    sys.exit(f"build-data: {msg}")


def rows(name):
    wb = openpyxl.load_workbook(os.path.join(RAW, name), data_only=True)
    return [list(r) for r in wb.worksheets[0].iter_rows(values_only=True)]


def clean(s):
    return " ".join(str(s or "").split())


def num(v, places=2):
    if v is None or v == "":
        return ""
    v = round(float(v), places)
    return int(v) if v == int(v) else v


def district_rows(table, first_col=0):
    """Rows whose first cell is a district number 501-540."""
    out = []
    for r in table:
        c = r[first_col]
        if isinstance(c, (int, float)) and 501 <= c <= 540:
            out.append(r)
    out.sort(key=lambda r: r[first_col])
    return out


def total_row(table, label_col, label):
    for r in table:
        if clean(r[label_col]).upper() == label:
            return r
    fail(f"no {label} row found")


def expect_header(table, row_idx, expected, name):
    got = [clean(c) for c in table[row_idx][: len(expected)]]
    if got != expected:
        fail(f"{name}: unexpected headings {got}, expected {expected}")


def write(name, header, data):
    path = os.path.join(OUT, name)
    with open(path, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        w.writerows(data)
    print(f"wrote data/{name} ({len(data)} rows)")


def build_revenue():
    t = rows(FILES["revenue"])
    expect_header(t, 2, ["No.", "District", "Taxes", "Tuition", "Fees", "Grants", "CPPRT**",
                         "State", "Federal", "Other", "Total"], "Table IV-11")
    keys = ["local_taxes", "tuition", "fees", "iccb_grants", "cpprt", "other_state", "federal", "other", "total"]
    data = [[int(r[0]), clean(r[1])] + [num(v) for v in r[2:11]] for r in district_rows(t)]
    tot = total_row(t, 1, "STATE TOTALS")
    data.append(["total", "State totals"] + [num(v) for v in tot[2:11]])
    write("revenue.csv", ["district_no", "district"] + keys, data)
    return {r[0]: r[1] for r in data if r[0] != "total"}


def build_grants():
    t = rows(FILES["grants"])
    expect_header(t, 1, ["Dist. No.", "District", "Base Operating Grant", "Small College Grant",
                         "Equalization Grant", "Legislative Add On", "Veterans Grant",
                         "Performance Grant", "Total Grants"], "Table IV-7")
    keys = ["base_operating", "small_college", "equalization", "city_colleges_add_on",
            "veterans", "performance", "total"]
    data = [[int(r[0]), clean(r[1])] + [num(v) for v in r[2:9]] for r in district_rows(t)]
    tot = total_row(t, 1, "TOTAL")
    data.append(["total", "Total"] + [num(v) for v in tot[2:9]])
    write("state-grants.csv", ["district_no", "district"] + keys, data)
    return {r[0]: r[1] for r in data if r[0] != "total"}


def build_tuition():
    t = rows(FILES["tuition"])
    expect_header(t, 1, ["Dist. No.", "District", "FY 2025 Per Capita Costs",
                         "FY 2025 Student Tuition & Fee Rates"], "Table IV-8")
    data = [[int(r[0]), clean(r[1]), num(r[2]), num(r[3])] for r in district_rows(t)]
    avg = total_row(t, 1, "AVERAGES")
    data.append(["average", "Average of districts", num(avg[2]), num(avg[3])])
    write("tuition.csv", ["district_no", "district", "per_capita_cost", "tuition_and_fees_per_credit_hour"], data)


def year_columns(header, word):
    """Map 'FY 2015 Total Grants' style headings to fy2015 column names."""
    cols = []
    for i, h in enumerate(header):
        h = clean(h)
        if h.startswith("FY ") or h.startswith("Annual FY"):
            year = [p for p in h.split() if p.isdigit() and len(p) == 4]
            if not year or word not in h:
                fail(f"unexpected year heading {h!r}")
            cols.append((i, "fy" + year[0]))
    return cols


def build_trend():
    t = rows(FILES["trend"])
    cols = year_columns(t[1], "Total Grants")
    if [c[1] for c in cols] != [f"fy{y}" for y in range(2015, 2026)]:
        fail("Table IV-2: expected FY2015 to FY2025")
    data = [[int(r[0]), clean(r[1])] + [num(r[i]) for i, _ in cols] for r in district_rows(t)]
    tot = total_row(t, 1, "TOTALS")
    data.append(["total", "Totals"] + [num(tot[i]) for i, _ in cols])
    write("grants-trend.csv", ["district_no", "district"] + [c[1] for c in cols], data)


def build_fte():
    # FY2012-FY2025 from the 2026 Data Book; FY2011 from the 2025 Data Book, which starts a year earlier.
    t = rows(FILES["fte"])
    cols = year_columns(t[1], "FTE")
    if [c[1] for c in cols] != [f"fy{y}" for y in range(2012, 2026)]:
        fail("Table IV-1 (2026): expected FY2012 to FY2025")
    old = rows(FILES["fte_fy2011"])
    old_cols = year_columns(old[1], "FTE")
    if old_cols[0][1] != "fy2011":
        fail("Table IV-1 (2025): expected FY2011 first")
    i11 = old_cols[0][0]
    fy2011 = {int(r[0]): num(r[i11], 1) for r in district_rows(old)}
    data = [[int(r[0]), clean(r[1]), fy2011[int(r[0])]] + [num(r[i], 1) for i, _ in cols] for r in district_rows(t)]
    tot = total_row(t, 1, "TOTALS")
    old_tot = total_row(old, 1, "TOTALS")
    data.append(["total", "Totals", num(old_tot[i11], 1)] + [num(tot[i], 1) for i, _ in cols])
    write("enrollment.csv", ["district_no", "district", "fy2011"] + [c[1] for c in cols], data)


def build_staff():
    data = []
    for key, table, name in FILES["staff"]:
        t = rows(name)
        if "FALL 2023" not in " ".join(clean(c) for c in t[3] if c):
            fail(f"{table}: expected Fall 2023")
        head = [clean(c) for c in t[7]]
        if head[5:13] != ["Male", "Female", "FTE", "Male", "Female", "FTE", "Headcount", "FTE"]:
            fail(f"{table}: unexpected headings {head}")
        tot = total_row(t, 4, "TOTALS")
        full_time = int(tot[7])            # full-time: headcount equals FTE
        part_time = int(tot[8]) + int(tot[9])  # part-time headcount = male + female
        total = int(tot[11])
        if full_time + part_time != total:
            fail(f"{table}: full-time + part-time != total headcount")
        data.append([key, table, "Fall 2023", full_time, part_time, total, num(tot[10])])
    write("staff.csv", ["category", "iccb_table", "term", "full_time_headcount",
                        "part_time_headcount", "total_headcount", "part_time_fte"], data)


def build_districts(short, full):
    if set(short) != set(full) or len(short) != 39:
        fail("district numbers differ between Table IV-11 and Table IV-7")
    data = [[d, short[d], full[d]] for d in sorted(short)]
    write("districts.csv", ["district_no", "short_name", "college_name"], data)


if __name__ == "__main__":
    short = build_revenue()
    full = build_grants()
    build_tuition()
    build_trend()
    build_fte()
    build_staff()
    build_districts(short, full)
