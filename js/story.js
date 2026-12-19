// The scroll story: the 22-cent opening and the step cards that move the squares.
// Figures are read from the data files when the page loads, so the graphic always
// matches data/. The step text in index.html quotes the same figures.
(function () {
  "use strict";

  var S = window.Squares;
  var PHONE = window.matchMedia("(max-width: 899px)");
  var REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ------------------------------------------------------------------ data
  function csv(text) {
    var lines = text.trim().split(/\r?\n/), head = lines.shift().split(",");
    return lines.map(function (line) {
      var row = {}, cells = line.split(",");
      head.forEach(function (h, i) { row[h] = cells[i]; });
      return row;
    });
  }
  function get(url, parse) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return parse ? r.text().then(parse) : r.json();
    });
  }
  function num(v) { return v ? parseFloat(v) : 0; }
  function millions(v) { return "$" + Math.round(v / 1e6).toLocaleString("en-US") + " million"; }

  // ------------------------------------------------------------------ reading progress
  // A thin bar across the top of the screen that fills as the reader scrolls down the page
  (function () {
    var bar = document.getElementById("progress");
    if (!bar) return;
    var queued = false;
    function draw() {
      queued = false;
      var room = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (room > 0 ? Math.min(1, window.pageYOffset / room) : 0).toFixed(4) + ")";
    }
    function later() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    draw();
  })();

  // ------------------------------------------------------------------ the 22-cent opening
  // Fill the Illinois outline from the bottom up to the funded share of its area.
  function polygonFromPath(d) {
    return d.replace(/[MZ]/g, "").split("L").map(function (p) { return p.split(",").map(Number); });
  }
  function area(poly) {
    var a = 0;
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return Math.abs(a) / 2;
  }
  function below(poly, y) { // the part of the polygon with svg y >= y (the bottom part)
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length], pin = p[1] >= y, qin = q[1] >= y;
      if (pin) out.push(p);
      if (pin !== qin) out.push([p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0]), y]);
    }
    return out;
  }
  function fillLine(poly, share) {
    var total = area(poly), lo = 0, hi = 600;
    for (var k = 0; k < 40; k++) {
      var mid = (lo + hi) / 2;
      if (area(below(poly, mid)) / total > share) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function hook(formula) {
    var ra = formula.rate_adjustment;
    var share = ra.base_operating_appropriation / ra.full_funding_amount;
    var cents = Math.round(share * 100);
    document.querySelectorAll('[data-fig="cents"]').forEach(function (el) { el.textContent = cents; });
    document.querySelectorAll('[data-fig="unpaid"]').forEach(function (el) { el.textContent = 100 - cents; });
    document.querySelectorAll('[data-fig="full"]').forEach(function (el) { el.textContent = millions(ra.full_funding_amount); });
    document.querySelectorAll('[data-fig="paid"]').forEach(function (el) { el.textContent = millions(ra.base_operating_appropriation); });
    document.querySelectorAll('[data-fig="full-m"]').forEach(function (el) { el.textContent = millions(ra.full_funding_amount); });
    document.querySelectorAll('[data-fig="paid-m"]').forEach(function (el) { el.textContent = millions(ra.base_operating_appropriation); });
    document.querySelectorAll('[data-fig="gap-m"]').forEach(function (el) { el.textContent = millions(ra.necessary_rate_adjustment); });
    var path = document.querySelector("#il-clip path");
    var y = fillLine(polygonFromPath(path.getAttribute("d")), share);
    document.getElementById("il-fill").setAttribute("y", y.toFixed(1));
    // Phones: a small copy of the filled outline beside the big 22 cents
    var mini = document.getElementById("cents-il");
    if (mini) {
      mini.innerHTML = '<rect x="0" y="' + y.toFixed(1) + '" width="316" height="200" class="il-fill" clip-path="url(#il-clip)"/>' +
        '<path class="il-line" d="' + path.getAttribute("d") + '"/>';
    }
    // Steps 11 and 12 reuse the outline: the fill slides up to the same line
    document.getElementById("gap-fill").style.setProperty("--fill-y", y.toFixed(1) + "px");
    // Centre the "22 cents budgeted" label in the filled part
    var part = below(polygonFromPath(path.getAttribute("d")), y), cx = 0, cy = 0, a6 = 0;
    for (var i = 0; i < part.length; i++) {
      var p = part[i], q = part[(i + 1) % part.length], cr = p[0] * q[1] - q[0] * p[1];
      a6 += cr * 3; cx += (p[0] + q[0]) * cr; cy += (p[1] + q[1]) * cr;
    }
    cx /= a6; cy /= a6;
    [["il-paid", -14], ["il-paid-1", 12], ["il-paid-2", 32], ["gap-paid", -4], ["gap-paid-1", 16]].forEach(function (t) {
      var el = document.getElementById(t[0]);
      el.setAttribute("x", cx.toFixed(1));
      el.setAttribute("y", (cy + t[1]).toFixed(1));
    });
  }

  // ------------------------------------------------------------------ arrangements
  var FY25 = { title: "Every $100 of operating money, FY2025", sub: "Each square is $1 of every $100" };
  var FORMULA = { title: "Base operating grants, FY2027", sub: "The dashed outline is the full formula amount" };
  var Y2002 = { title: "Every $100 of revenue, 2002", sub: "Three main sources only, from IBHE" };
  var Y2019 = { title: "Every $100 of revenue, 2019", sub: "Three main sources only, from IBHE. Shares add to 99 because of rounding" };

  function arrangements(revenue, grants, history, formula) {
    var T = revenue.filter(function (r) { return r.district_no === "total"; })[0];
    var G = grants.filter(function (r) { return r.district_no === "total"; })[0];
    // Five groups (site plan, section 5)
    var n = S.roundTo(100, [
      ["property", num(T.local_taxes)],
      ["tuition", num(T.tuition) + num(T.fees)],
      ["state", num(T.iccb_grants)],
      ["cpprt", num(T.cpprt)],
      ["other", num(T.federal) + num(T.other_state) + num(T.other)]
    ]);
    // The state squares split by grant type, using Table IV-7's shares
    var s = S.roundTo(n.state, [
      ["base", num(G.base_operating)],
      ["equalization", num(G.equalization)],
      ["otherstate", num(G.small_college) + num(G.city_colleges_add_on) + num(G.veterans) + num(G.performance)]
    ]);
    // Statewide dollars for each colour, for the labels and the numbers tables
    var amounts = {
      property: num(T.local_taxes), tuition: num(T.tuition) + num(T.fees), state: num(T.iccb_grants),
      base: num(G.base_operating), equalization: num(G.equalization),
      otherstate: num(G.small_college) + num(G.city_colleges_add_on) + num(G.veterans) + num(G.performance),
      cpprt: num(T.cpprt), other: num(T.federal) + num(T.other_state) + num(T.other)
    };
    function fill(list) {
      var out = [];
      list.forEach(function (p) { for (var i = 0; i < p[1]; i++) out.push(p[0]); });
      return out;
    }
    var rest = n.cpprt + n.other;
    var three = [["property", n.property], ["tuition", n.tuition], ["state", n.state], ["empty", rest]];
    var split = function (eq, other) {
      return [["property", n.property], ["tuition", n.tuition], ["base", s.base],
              [eq ? "equalization" : "statelater", s.equalization], [other ? "otherstate" : "statelater", s.otherstate],
              ["empty", rest]];
    };
    var all = [["property", n.property], ["tuition", n.tuition], ["base", s.base], ["equalization", s.equalization],
               ["otherstate", s.otherstate], ["cpprt", n.cpprt], ["other", n.other]];
    // 2002 and 2019: whole-number shares as published, so no rounding step. 2019 adds to 99.
    function year(y) {
      var h = history.revenue_shares.years[y];
      var list = [["property", h.local_property_taxes], ["tuition", h.tuition_and_fees], ["state", h.state]];
      var total = h.local_property_taxes + h.tuition_and_fees + h.state;
      if (total < 100) list.push(["rounding", 100 - total]);
      return fill(list);
    }
    var ra = formula.rate_adjustment;
    function fy25(o) { o.kind = "fy2025"; o.head = FY25; return o; }
    return {
      counts: n, state: s, amounts: amounts,
      gapFigures: { full: ra.full_funding_amount, paid: ra.base_operating_appropriation, gap: ra.necessary_rate_adjustment },
      three:          fy25({ want: fill(three) }),
      property:       fy25({ want: fill(three), focus: ["property"] }),
      tuition:        fy25({ want: fill(three), focus: ["tuition"] }),
      state:          fy25({ want: fill(three), focus: ["state"] }),
      base:           fy25({ want: fill(split(false, false)), focus: ["base"] }),
      equalization:   fy25({ want: fill(split(true, false)), focus: ["equalization"] }),
      "other-grants": fy25({ want: fill(split(true, true)), focus: ["base", "equalization", "otherstate"] }),
      rest:           fy25({ want: fill(all), focus: ["cpprt", "other"] }),
      full:           fy25({ want: fill(all) }),
      formula:        { kind: "outline", outline: "formula", head: FORMULA },
      gap:            { kind: "outline", outline: "gap", head: FORMULA },
      y2002:          { kind: "history", year: "2002", want: year("2002"), head: Y2002 },
      y2019:          { kind: "history", year: "2019", want: year("2019"), head: Y2019 },
      absorb:         { kind: "history", year: "2019", want: year("2019"), focus: ["tuition"], head: Y2019, callouts: true }
    };
  }

  // ------------------------------------------------------------------ legend and description
  function describe(arr) {
    var counts = {}, order = [];
    arr.want.forEach(function (c) { if (!counts[c]) { counts[c] = 0; order.push(c); } counts[c]++; });
    return order.map(function (c) { return { cat: c, n: counts[c], on: !arr.focus || arr.focus.indexOf(c) >= 0 }; });
  }
  function legend(el, arr) {
    var linked = arr.kind === "fy2025" && window.Panels;
    el.innerHTML = describe(arr).map(function (d) {
      var cat = S.CATS[d.cat];
      var inner = '<i class="sw sq-' + d.cat + '" style="--sq:' + cat.color + '">' + S.svg(cat.icon) + "</i><span>" + cat.label + " <b>" + d.n + "</b></span>";
      var cls = d.on || d.cat === "empty" || d.cat === "rounding" ? "" : "dim";
      if (linked && cat.panel) inner = '<button type="button" class="legend-btn" data-cat="' + d.cat + '" aria-label="' + cat.label + ", " + d.n + ' squares. More about ' + cat.label.toLowerCase() + '">' + inner + '<span class="info" aria-hidden="true">ⓘ</span></button>';
      return '<li class="' + cls + '">' + inner + "</li>";
    }).join("");
  }
  function money(v) {
    return v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + " billion" : "$" + (v / 1e6).toFixed(1) + " million";
  }
  // "Show the numbers": the same figures as a small table
  function numbersTable(arr, arrs) {
    var rows;
    if (arr.kind === "outline") {
      var g = arrs.gapFigures;
      rows = [["Full formula amount", money(g.full), "100%"], ["Budgeted by the state", money(g.paid), (g.paid / g.full * 100).toFixed(1) + "%"],
              ["Not paid by the state", money(g.gap), (g.gap / g.full * 100).toFixed(1) + "%"]];
      return table(["", "FY2027", "Share"], rows);
    }
    rows = describe(arr).map(function (d) {
      var amt = arr.kind === "fy2025" && arrs.amounts[d.cat] != null ? money(arrs.amounts[d.cat]) : "";
      return [S.CATS[d.cat].label, d.n, amt];
    });
    return table(["Source", "Squares", arr.kind === "fy2025" ? "FY2025 dollars" : ""], rows);
  }
  function table(head, rows) {
    var h = head.map(function (x) { return '<th scope="col">' + x + "</th>"; }).join("");
    var b = rows.map(function (r) {
      return '<tr><th scope="row">' + r[0] + "</th>" + r.slice(1).map(function (c) { return '<td class="num">' + c + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<table class="figures"><thead><tr>' + h + "</tr></thead><tbody>" + b + "</tbody></table>";
  }
  function sentence(arr, arrs) {
    if (arr.kind === "outline") {
      var g = arrs.gapFigures;
      return arr.outline === "formula"
        ? "An outline of Illinois standing for the " + money(g.full) + " the formula calls for."
        : "The outline is filled to " + Math.round(g.paid / g.full * 100) + " percent: " + money(g.paid) + " budgeted, " + money(g.gap) + " not paid by the state.";
    }
    return arr.head.title + ". " + describe(arr).map(function (d) { return S.CATS[d.cat].label + " " + d.n; }).join(", ") + " out of 100.";
  }

  // ------------------------------------------------------------------ scroll
  function start(arrs) {
    var gridEl = document.getElementById("grid");
    var grid = new S.SquareGrid(gridEl);
    var legendEl = document.getElementById("legend");
    var desc = document.getElementById("grid-desc");
    var panel = document.getElementById("panel");
    var viewGrid = panel.querySelector(".view-grid"), viewOutline = panel.querySelector(".view-outline");
    var callouts = document.getElementById("callouts");
    var hint = document.getElementById("sq-hint");
    var tip = document.getElementById("tip");
    var numbersBtn = document.getElementById("numbers-btn"), numbers = document.getElementById("numbers");
    var steps = Array.prototype.slice.call(document.querySelectorAll("#steps .step[data-state]"));
    var current = null, arr = null;

    function columns() {
      grid.setColumns(PHONE.matches ? 5 : 10); // 5 x 20 on phones (site plan, section 6)
    }
    function activate(step) {
      if (!step || step === current) return;
      current = step;
      arr = arrs[step.dataset.state];
      hideTip();
      document.getElementById("ptitle").textContent = arr.head.title;
      document.getElementById("psub").textContent = arr.head.sub;
      var outline = arr.kind === "outline";
      viewGrid.hidden = outline;
      viewOutline.hidden = !outline;
      if (outline) {
        viewOutline.className = "panel-body view-outline show-" + arr.outline;
      } else {
        grid.show(arr.want, arr.focus);
        legend(legendEl, arr);
      }
      // The hint shows where the squares and legend open a detail panel
      hint.hidden = !(arr.kind === "fy2025" && window.Panels);
      hint.textContent = matchMedia("(hover: hover)").matches ? "Click a square or a source to learn more" : "Tap a square or a source to learn more";
      callouts.hidden = !arr.callouts;
      panel.classList.toggle("has-callouts", !!arr.callouts);
      desc.textContent = sentence(arr, arrs);
      if (!numbers.hidden) numbers.innerHTML = numbersTable(arr, arrs);
      steps.forEach(function (s) { s.classList.toggle("on", s === step); });
      fit();
    }
    // Computers: when a long legend makes the panel taller than the screen, shrink the
    // squares so the legend and "Show the numbers" stay in view
    function fit() {
      gridEl.style.width = "";
      if (PHONE.matches || viewGrid.hidden) return;
      var over = panel.getBoundingClientRect().height + 32 - window.innerHeight;
      if (over > 0) gridEl.style.width = Math.max(220, gridEl.offsetWidth - over) + "px";
    }

    // A step becomes active once its top passes a line across the screen: the middle on
    // desktop, lower down on phones, where the squares fill the top of the screen.
    // Scrolling back up reverses the change.
    var ticking = false;
    function pick() {
      ticking = false;
      var line = window.innerHeight * (PHONE.matches ? 0.72 : 0.5), active = steps[0];
      steps.forEach(function (s) { if (s.getBoundingClientRect().top < line) active = s; });
      activate(active);
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(pick); } }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () { onScroll(); if (current) fit(); });
    PHONE.addEventListener ? PHONE.addEventListener("change", columns) : PHONE.addListener(columns);

    // Hover over a square, or tap it, to highlight its source and see its share and amount
    var tipCat = null;
    function showTip(cell) {
      var c = cell.cat;
      if (!c || c === "empty" || c === "rounding") return hideTip();
      var cat = S.CATS[c], count = arr.want.filter(function (x) { return x === c; }).length;
      var text = "<b>" + cat.label + "</b><br>" + count + " of 100 squares";
      if (arr.kind === "fy2025" && arrs.amounts[c] != null) text += " · " + money(arrs.amounts[c]) + " statewide, FY2025";
      if (arr.kind === "history") text += " in " + arr.year;
      if (arr.kind === "fy2025" && cat.panel && window.Panels) text += '<br><button type="button" class="linkish" data-cat="' + c + '">More about ' + cat.label.toLowerCase() + "</button>";
      tip.innerHTML = text;
      tip.hidden = false;
      gridEl.classList.add("hl");
      grid.cells.forEach(function (q) { q.classList.toggle("match", q.cat === c); });
      // Place the label above the square, or below it near the top, kept inside the panel
      var box = panel.getBoundingClientRect(), r = cell.getBoundingClientRect();
      var half = Math.min(tip.offsetWidth, box.width - 16) / 2;
      var x = Math.min(Math.max(r.left - box.left + r.width / 2, half + 8), box.width - half - 8);
      var above = r.top - box.top > tip.offsetHeight + 16;
      tip.classList.toggle("below", !above);
      tip.style.left = x + "px";
      tip.style.top = (above ? r.top - box.top : r.bottom - box.top) + "px";
      tipCat = c;
    }
    function hideTip() {
      tip.hidden = true;
      tipCat = null;
      gridEl.classList.remove("hl");
    }
    gridEl.addEventListener("pointerover", function (e) {
      var cell = e.target.closest(".sq");
      if (cell && e.pointerType === "mouse") showTip(cell);
    });
    gridEl.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") hideTip(); });
    gridEl.addEventListener("click", function (e) {
      var cell = e.target.closest(".sq");
      if (!cell) return;
      var c = cell.cat, cat = S.CATS[c];
      // Mouse: a click opens that source's detail panel. Touch: a tap shows the label first.
      if (matchMedia("(hover: hover)").matches && arr.kind === "fy2025" && cat && cat.panel && window.Panels) {
        window.Panels.openFor(c);
      } else if (tipCat === c) {
        hideTip();
      } else {
        showTip(cell);
      }
    });
    function openCat(e) {
      var b = e.target.closest("[data-cat]");
      if (b && window.Panels) window.Panels.openFor(b.dataset.cat, b);
    }
    tip.addEventListener("click", openCat);
    legendEl.addEventListener("click", openCat);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hideTip(); });

    numbersBtn.addEventListener("click", function () {
      var open = numbers.hidden;
      numbers.hidden = !open;
      numbersBtn.setAttribute("aria-expanded", open);
      numbersBtn.textContent = open ? "Hide the numbers" : "Show the numbers";
      if (open) numbers.innerHTML = numbersTable(arr, arrs);
    });

    // The 2002 and 2019 cards have a button that jumps between the two years
    document.querySelectorAll("[data-goto]").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = document.getElementById(b.dataset.goto);
        var line = window.innerHeight * (PHONE.matches ? 0.72 : 0.5);
        window.scrollBy({ top: t.getBoundingClientRect().top - line + 40, behavior: REDUCED.matches ? "auto" : "smooth" });
        t.querySelector("h2").setAttribute("tabindex", "-1");
        t.querySelector("h2").focus({ preventScroll: true });
      });
    });

    columns();
    gridEl.classList.add("no-anim");
    document.body.classList.add("js-story");
    // A shared link such as #step-5 opens with that step's card at the line
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && steps.indexOf(target) >= 0) {
      // Phones: the card's top just below the squares, which stay on top of the screen
      if (PHONE.matches) window.scrollTo(0, target.getBoundingClientRect().top + window.pageYOffset - window.innerHeight * 0.62);
      else target.scrollIntoView({ block: "center" });
    }
    pick();
    void gridEl.offsetWidth;
    gridEl.classList.remove("no-anim");
  }

  Promise.all([
    get("data/formula.json"),
    get("data/revenue.csv", csv),
    get("data/state-grants.csv", csv),
    get("data/history.json")
  ]).then(function (d) {
    hook(d[0]);
    start(arrangements(d[1], d[2], d[3], d[0]));
  }).catch(function (err) {
    // Without the data the page still reads as an article.
    if (window.console) console.error("Could not load the data files:", err);
  });
})();
