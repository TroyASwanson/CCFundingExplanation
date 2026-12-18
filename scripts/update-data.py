#!/usr/bin/env python3
"""Monthly check for new ICCB figures (run by .github/workflows/update-data.yml).

What it does:
  1. Looks for each watched ICCB spreadsheet in data/sources.json (sources with a
     "watch" pattern) on ICCB's Data Book pages, in the source's own Data Book and
     in any newer one.
  2. Same file, new content (ICCB revised it): replaces the file in data/raw/,
     rebuilds the CSV files with scripts/build-data.py and runs scripts/check-data.py,
     whose output lists every figure that changed.
  3. A newer Data Book has the table: downloads it to data/raw/incoming/ and does
     not rebuild, because a new year changes the page's text and the expected years
     in build-data.py. A person moves it into place.
  4. Looks for a newer Operating Technical Appendix (the PDF behind the 22-cent
     figure), which is never read automatically: it only reminds.
It never publishes. It writes a Markdown report for the pull request.

Usage: python3 scripts/update-data.py REPORT.md
Exit codes: 0 = nothing new, 10 = something new (see the report), 1 = the check
itself failed (ICCB moved or renamed something): the workflow opens an issue.
"""

import hashlib
import html
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = os.path.join(ROOT, "data", "sources.json")
INCOMING = os.path.join(ROOT, "data", "raw", "incoming")
BOOK_HOME = "https://www.iccb.org/divisions/research-and-analytics/{y}-data-book/"
BUDGETS = "https://www.iccb.org/divisions/financial-compliance-program-accountability/budgets-and-allocations/"
AGENT = "CCFundingExplanation data check (+https://github.com/TroyASwanson/CCFundingExplanation)"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def exists(url):
    try:
        get(url)
        return True
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return False
        raise


def links(page_html, base):
    out = []
    for h in re.findall(r'href="([^"]+)"', page_html):
        out.append(urllib.parse.urljoin(base, html.unescape(h)))
    return out


def book_files(year):
    """Every .xlsx link on a Data Book's section pages, or None if that book is not out."""
    home = BOOK_HOME.format(y=year)
    try:
        page = get(home).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    sections = sorted({u for u in links(page, home) if u.startswith(home) and u.rstrip("/") != home.rstrip("/")})
    files = []
    for s in sections:
        files += [u for u in links(get(s).decode("utf-8", "replace"), s) if u.lower().endswith(".xlsx")]
    return files


def sha(data):
    return hashlib.sha256(data).hexdigest()


def book_year(source):
    m = re.match(r"(\d{4}) Data Book", source.get("data_book") or "")
    return int(m.group(1)) if m else None


def main(report_path):
    doc = json.load(open(SOURCES))
    watched = [s for s in doc["sources"] if s.get("watch")]
    if not watched:
        sys.exit("update-data: no sources marked to watch in data/sources.json")
    today = date.today().isoformat()

    # Data Books from the oldest one a watched table comes from to two years past the newest.
    years = [book_year(s) for s in watched]
    if None in years:
        sys.exit("update-data: a watched source has no 'NNNN Data Book' in data_book")
    books = {}
    for y in range(min(years), max(years) + 3):
        files = book_files(y)
        if files is not None:
            books[y] = files
    if max(years) not in books:
        sys.exit(f"update-data: ICCB's {max(years)} Data Book page is gone or moved")

    revised, newer, moved, lines = [], [], [], []
    for s in watched:
        pattern = re.compile(s["watch"])
        found = None
        for y in sorted(books, reverse=True):
            hits = [u for u in books[y] if pattern.search(urllib.parse.unquote(u))]
            if hits and y >= book_year(s):
                found = (y, hits[0])
                break
        if not found:
            sys.exit(f"update-data: cannot find {s.get('table')} ({s['id']}) on ICCB's Data Book pages; "
                     f"the file may have been renamed (pattern {s['watch']!r})")
        y, url = found
        data = get(url)
        raw = os.path.join(ROOT, s["raw"])
        same_file = sha(data) == sha(open(raw, "rb").read())
        if y > book_year(s):
            if same_file:
                moved.append((s, url))
                continue
            os.makedirs(INCOMING, exist_ok=True)
            name = f"{y}-" + re.sub(r"[^A-Za-z0-9._-]+", "_", os.path.basename(urllib.parse.unquote(url)))
            with open(os.path.join(INCOMING, name), "wb") as f:
                f.write(data)
            newer.append((s, y, url, f"data/raw/incoming/{name}"))
        elif not same_file:
            with open(raw, "wb") as f:
                f.write(data)
            s["checked"] = today
            if url != s["url"]:
                s["url"] = url
            revised.append((s, url))

    # Technical Appendix: remind only.
    appendix = None
    try:
        page = get(BUDGETS).decode("utf-8", "replace")
        fys = []
        for u in links(page, BUDGETS):
            m = re.search(r"FY\s?(\d{2,4})\s*Operating\s*Technical\s*Appendix", urllib.parse.unquote(u), re.I)
            if m and u.lower().endswith(".pdf"):
                n = int(m.group(1))
                fys.append((n + 2000 if n < 100 else n, u))
        current = int(re.sub(r"\D", "", doc["formula_year"]))
        later = [f for f in fys if f[0] > current]
        if later:
            appendix = max(later)
    except urllib.error.URLError as e:
        lines.append(f"- Could not read ICCB's budgets page to look for a new Technical Appendix ({e}).")

    if not (revised or newer or appendix):
        print("No new ICCB figures.")
        for s, url in moved:
            print(f"(ICCB also lists the same {s.get('table')} file at {url})")
        return 0

    out = [f"Monthly ICCB data check, {today}. Nothing here is live until Troy reviews and merges it.", ""]
    if revised:
        out += ["## ICCB revised these files", ""]
        out += [f"- {s.get('table')}: {s['title']} ({url})" for s, url in revised]
        build = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "build-data.py")],
                               capture_output=True, text=True)
        out += ["", "### Rebuilding the data files", "", "```", (build.stdout + build.stderr).strip(), "```", ""]
        if build.returncode == 0:
            check = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "check-data.py")],
                                   capture_output=True, text=True)
            out += ["### Data check (each `sources.json` line is a figure that changed)", "", "```",
                    (check.stdout + check.stderr).strip(), "```", "",
                    "To finish: update each changed figure in `data/sources.json` and every place the page text "
                    "quotes it, until the data check passes.", ""]
        else:
            out += ["The rebuild stopped, so ICCB may have changed the table's layout. "
                    "`scripts/build-data.py` needs updating before these figures can be used.", ""]
    if newer:
        out += ["## A newer Data Book has these tables", "",
                "Saved to `data/raw/incoming/` and not used yet. Using them means a new data year for the page:",
                "update the file names and expected years in `scripts/build-data.py`, the entries in "
                "`data/sources.json`, and the page text, then run both scripts.", ""]
        out += [f"- {s.get('table')} ({s.get('year')} now): {y} Data Book file {url}, saved as `{path}`"
                for s, y, url, path in newer]
        out.append("")
    if appendix:
        out += ["## New Operating Technical Appendix", "",
                f"ICCB has posted the FY{appendix[0]} Technical Appendix: {appendix[1]}",
                "Its figures (including the 22-cent figure) are typed in by hand: update `data/formula.json` "
                "and the page text from it.", ""]
    out += lines
    with open(SOURCES, "w") as f:
        f.write(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    with open(report_path, "w") as f:
        f.write("\n".join(out) + "\n")
    print("\n".join(out))
    return 10


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: update-data.py REPORT.md")
    sys.exit(main(sys.argv[1]))
