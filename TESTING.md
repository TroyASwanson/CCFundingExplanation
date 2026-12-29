# Testing

Results of the Milestone 6 checks, run on 18 December 2026 against a local copy of the site.

## Automated checks (done)

| Check | Tool | Result |
|---|---|---|
| Accessibility | axe-core (WCAG 2.0 A/AA, 2.1 AA, best practice), desktop 1280×850 and iPhone 13, at the top, steps 2, 6, 10, 12, 13b and 14, with a district panel open and with a detail panel open | 3 problems found and fixed, then 0 |
| Speed, phone | Lighthouse, mobile preset | Performance 99, Accessibility 100, Best practices 100, SEO 100. First paint 1.7 s, layout shift 0.001, 229 KiB in all |
| Speed, desktop | Lighthouse, desktop preset | 99, 100, 100, 100. First paint 0.5 s, layout shift 0.066 |
| Keyboard only | Tab through the whole page (142 stops) | Logical order, every stop visible. 2 problems fixed (below) |
| Reduced motion | Chromium with reduced motion on | Squares change with no animation, no errors |
| No JavaScript | Chromium with JavaScript off | All 16 steps, 15 "More detail" sections and the sources table readable, no sideways scrolling |
| Phone sizes | iPhone SE (320 wide), Android 360×740, Pixel 7, iPhone 13, iPad Mini | No sideways scrolling, no errors, 5 by 20 grid fits on all |
| Icon contrast | Ink against every square colour | At least 5.23:1 (target 4.5:1) |
| Data | `scripts/check-data.py` | All checks pass |

### Fixed in this milestone

1. Dimmed legend labels were too faint (contrast). The text now uses the muted grey and only the swatch fades.
2. The two scrolling tables could not be reached by keyboard on phones. They now take focus and have a label.
3. The district panel jumped from a level 2 heading to level 4 on phones. Headings now go in order.
4. A focused district on the map looked the same as a hovered one. Keyboard focus now shows a thicker dark outline.
5. The map itself took an empty Tab stop before the first district. Removed.

### Not fixed, by choice

- JavaScript is not minified, since the site has no build step.
- Lighthouse notes about cache times and server delay come from the local test server, so they will differ on GitHub Pages.

## Checks Troy needs to run on real devices

Only Chromium is available in the test machine, so Firefox and Safari engines were not run here.

- [ ] iPhone, Safari: scroll the whole story, tap squares, open and swipe down a detail panel, tap districts on the map
- [ ] iPhone, VoiceOver: read the opening, a step, the "Show the numbers" table, and a district panel
- [ ] Android phone, Chrome: the same scroll and tap run
- [ ] Windows, NVDA with Chrome or Firefox: the same reading run, and the map with the keyboard
- [ ] Firefox and Edge on a computer: scroll the story and open a district
- [ ] Mac, Safari: scroll the story and open a district

## Funding ramp page (`ramp.html`), 28 December 2026

Run on a local copy, in Chromium only.

| Check | Result |
|---|---|
| Accessibility (axe-core), 1366×768 and 390×844, at 8 points down the page | Low contrast on faded meters and bar labels fixed, then 0 problems |
| Screen sizes 320, 390, 820 and 1366 wide | No sideways scrolling, no errors |
| Scrolling, year slider, college picker, More detail panels | Work |
| No JavaScript | All 15 steps read as text. The year-by-year table needs JavaScript |
| Data (`scripts/check-data.py`) | All checks pass, including the dollar figures that come from `data/ramp.json` |

- [ ] iPhone, Safari and Android, Chrome: scroll the climb, drag the year slider, pick a college
