# Community College Funding in Illinois

A scroll-driven explainer on where Illinois community colleges get their money, made by the Cook County College Teachers Union (CCCTU, AFT Local 1600). Plain HTML, CSS and JavaScript, hosted on GitHub Pages, with no build step, no tracking and no analytics.

Revenue figures are FY2025 audited operating revenue (ICCB Data Book Table IV-11). Formula figures are FY2027 (ICCB Operating Technical Appendix). Every number on the page comes from a file in `data/` and is listed with its source in `data/sources.json`.

## Files

| Path | What it holds |
| --- | --- |
| `index.html` | The page text and structure, readable without JavaScript |
| `formula.html` | Breakout page from step 15: a rose chart of what the FY2027 formula recommends for each district and what it actually gets, with enrollment |
| `districts.html` | Breakout page from step 15: the district map on its own page, with a college-by-college table |
| `ramp.html` | Breakout page from step 1: the proposed funding ramp (Community College Funding Adequacy Act), with the climb to 80 cents year by year |
| `css/site.css` | Dashboard colours, type and layout |
| `css/breakouts.css` | Styles for the two breakout pages and the step 15 links to them |
| `css/ramp.css` | Styles for `ramp.html` |
| `js/squares.js` | The 100 squares, their icons and how they move |
| `js/story.js` | The 22¢ opening, the scroll steps, square labels and Show the numbers |
| `js/panels.js` | The More detail panels |
| `js/map.js` | The district map, Chicagoland inset, district panels and Find your college list |
| `js/sources.js` | Builds the Sources section from `data/sources.json` |
| `js/rose.js` | The rose chart, pop-up, detail panel and table on `formula.html` |
| `js/district-table.js` | The college-by-college table on `districts.html` |
| `js/ramp.js` | The filling Illinois outline, year slider and college picker on `ramp.html` |
| `data/revenue.csv` | Operating revenue by source, each district and the state total (Table IV-11, FY2025) |
| `data/state-grants.csv` | State grants by type, each district and the total (Table IV-7, FY2025) |
| `data/tuition.csv` | Tuition and fees per credit hour and per capita cost (Table IV-8, FY2025) |
| `data/grants-trend.csv` | ICCB operating grants, FY2015 to FY2025 (Table IV-2) |
| `data/enrollment.csv` | Full-time-equivalent students, FY2011 to FY2025 (Table IV-1: FY2011 from the 2025 Data Book, the rest from the 2026 Data Book) |
| `data/staff.csv` | Faculty and staff headcounts, statewide (Tables II-1 to II-4, fall 2023) |
| `data/districts.csv` | District numbers with short and full college names |
| `data/formula.json` | FY2027 formula figures, typed in from the Technical Appendix PDF |
| `data/formula-districts.csv` | FY2027 formula by district: funded credit hours (Table 12) times the full Table 6 rates, base operating allocations (Table 13), full and paid equalization (Table 15). Typed in from the Technical Appendix PDF |
| `data/ramp.json` | Inputs for the funding ramp page, from the November 5, 2026 proposal. The page works out every year from these |
| `data/history.json` | 2002 to 2023 comparison figures from the Partnership for College Completion and other reports |
| `data/sources.json` | Every figure on the page with its source, table, year and link |
| `data/districts-geo.json` | District outlines as SVG paths, from the Community College Shortfall Map |
| `data/raw/` | The original ICCB spreadsheets and the Technical Appendix PDF |
| `scripts/build-data.py` | Rebuilds the CSV files from `data/raw/` |
| `scripts/check-data.py` | Checks the data files and `sources.json` |
| `scripts/update-data.py` | The monthly check for new ICCB figures |
| `.github/workflows/update-data.yml` | Runs that check on the 3rd of each month |
| `TESTING.md` | Test results, and the checks to run on real phones and screen readers |
| `scripts/illinois-outline.py` | Builds the Illinois outline used in the opening and the state icon |
| `scripts/share-image.html` | Builds `assets/share-22-cents.png`, the 1200 by 630 picture shown when someone shares a link. Rebuild it if the 22 cents changes (steps inside the file), and update the `og:` and `twitter:` text in the three pages |
| `scripts/geo.py` | Rebuilds `data/districts-geo.json` from US Census county shapes |

The monthly data-update job arrives at launch (milestone 8).

## Viewing locally

The page loads its data with `fetch`, which browsers block for files opened straight from disk. Start a small local server from the repository folder and open http://localhost:8000:

```sh
python3 -m http.server 8000
```

## Updating the data each year

A GitHub Action (`.github/workflows/update-data.yml`, running `scripts/update-data.py`) checks ICCB's Data Book pages on the 3rd of each month. If ICCB revises a file the page uses, it rebuilds the data, runs the data check and opens a pull request listing the figures that changed. If a newer Data Book has one of the tables, it saves the files to `data/raw/incoming/` and opens a pull request with the steps below. If ICCB posts a newer Operating Technical Appendix, the pull request says so, since its figures are typed in by hand. If it cannot find a file, it opens an issue instead. It never publishes anything: nothing changes on the live page until Troy merges. It can also be run by hand from the Actions tab ("Run workflow").

To move the page to a new data year by hand:

1. Download the new ICCB Data Book spreadsheets (Tables IV-1, IV-2, IV-7, IV-8, IV-11 and II-1 to II-4) into `data/raw/`, and update the file names and expected years at the top of `scripts/build-data.py`.
2. Rebuild the CSV files: `pip install openpyxl`, then `python3 scripts/build-data.py`.
3. When a new Technical Appendix comes out, type its figures into `data/formula.json` by hand.
4. Update the years, links and "checked" dates in `data/sources.json`.
5. Run `python3 scripts/check-data.py`. It confirms that districts add up to ICCB's totals, that every set of squares adds up to 100, and that every figure in `sources.json` still matches the data. Where a figure changed, it says which one, so you can update the value and the page text that quotes it.
6. Open a pull request. The same check runs automatically on every pull request.

The squares round each source's share to whole squares and give any leftover square to the source with the largest remainder, so they always add up to exactly 100.

## Updating the funding ramp page

The dollar amounts come from `data/ramp.json`. Change a number there, run `python3 scripts/check-data.py`, and update the text in `ramp.html` that it lists. The drawing, the meters and the year-by-year table follow the file by themselves.

Once the bill is on the state website, replace the two notes marked `class="draft"` in `ramp.html` with a link to its full text, and check the summaries against the filed version.

## Credits

District boundaries are copied unchanged from the [Community College Shortfall Map](https://github.com/TroyASwanson/ComCollegeShortfallMap) (`data/geo.json` and `scripts/geo.py`, commit 1765c84). They are assembled from whole or partial US Census county shapes, so they are approximate. Troy checked the Chicagoland districts in Milestone 5.
