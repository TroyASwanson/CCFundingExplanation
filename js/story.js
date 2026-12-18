// The scroll story: the 22-cent opening and the step cards that move the squares.
// Figures are read from the data files when the page loads, so the graphic always
// matches data/. The step text in index.html quotes the same figures.
(function () {
  "use strict";

  var S = window.Squares;
  var PHONE = window.matchMedia("(max-width: 899px)");
  var params = new URLSearchParams(location.search);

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
    var path = document.querySelector("#il-clip path");
    var y = fillLine(polygonFromPath(path.getAttribute("d")), share);
    document.getElementById("il-fill").setAttribute("y", y.toFixed(1));
    // Centre the "22 cents budgeted" label in the filled part
    var part = below(polygonFromPath(path.getAttribute("d")), y), cx = 0, cy = 0, a6 = 0;
    for (var i = 0; i < part.length; i++) {
      var p = part[i], q = part[(i + 1) % part.length], cr = p[0] * q[1] - q[0] * p[1];
      a6 += cr * 3; cx += (p[0] + q[0]) * cr; cy += (p[1] + q[1]) * cr;
    }
    cx /= a6; cy /= a6;
    [["il-paid", -14], ["il-paid-1", 12], ["il-paid-2", 32]].forEach(function (t) {
      var el = document.getElementById(t[0]);
      el.setAttribute("x", cx.toFixed(1));
      el.setAttribute("y", (cy + t[1]).toFixed(1));
    });
  }

  // ------------------------------------------------------------------ arrangements
  function arrangements(revenue, grants) {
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
    return {
      counts: n, state: s,
      three:          { want: fill(three) },
      property:       { want: fill(three), focus: ["property"] },
      tuition:        { want: fill(three), focus: ["tuition"] },
      state:          { want: fill(three), focus: ["state"] },
      base:           { want: fill(split(false, false)), focus: ["base"] },
      equalization:   { want: fill(split(true, false)), focus: ["equalization"] },
      "other-grants": { want: fill(split(true, true)), focus: ["base", "equalization", "otherstate"] },
      rest:           { want: fill(all), focus: ["cpprt", "other"] },
      full:           { want: fill(all) }
    };
  }

  // ------------------------------------------------------------------ legend and description
  function describe(arr) {
    var counts = {}, order = [];
    arr.want.forEach(function (c) { if (!counts[c]) { counts[c] = 0; order.push(c); } counts[c]++; });
    return order.map(function (c) { return { cat: c, n: counts[c], on: !arr.focus || arr.focus.indexOf(c) >= 0 }; });
  }
  function legend(el, arr) {
    el.innerHTML = describe(arr).map(function (d) {
      var cat = S.CATS[d.cat];
      return '<li class="' + (d.on || d.cat === "empty" ? "" : "dim") + '"><i class="sw sq-' + d.cat + '" style="--sq:' + cat.color + '">' +
        S.svg(cat.icon) + "</i><span>" + cat.label + " <b>" + d.n + "</b></span></li>";
    }).join("");
  }
  function sentence(arr) {
    return describe(arr).map(function (d) { return S.CATS[d.cat].label + " " + d.n; }).join(", ") + " out of 100.";
  }

  // ------------------------------------------------------------------ scroll
  function start(arrs) {
    var gridEl = document.getElementById("grid");
    var grid = new S.SquareGrid(gridEl);
    var legendEl = document.getElementById("legend");
    var desc = document.getElementById("grid-desc");
    var steps = Array.prototype.slice.call(document.querySelectorAll("#steps .step[data-state]"));
    var current = null;

    function columns() {
      var forced = parseInt(params.get("grid"), 10); // ?grid=10 to compare layouts on a phone
      grid.setColumns(PHONE.matches ? (forced === 10 ? 10 : 5) : 10);
      document.body.classList.toggle("grid-10", PHONE.matches && forced === 10);
    }
    function activate(step) {
      if (!step || step === current) return;
      current = step;
      var arr = arrs[step.dataset.state];
      grid.show(arr.want, arr.focus);
      legend(legendEl, arr);
      desc.textContent = sentence(arr);
      steps.forEach(function (s) { s.classList.toggle("on", s === step); });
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
    window.addEventListener("resize", onScroll);
    PHONE.addEventListener ? PHONE.addEventListener("change", columns) : PHONE.addListener(columns);

    columns();
    gridEl.classList.add("no-anim");
    document.body.classList.add("js-story");
    // A shared link such as #step-5 opens with that step's card at the line
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && steps.indexOf(target) >= 0) target.scrollIntoView({ block: PHONE.matches ? "end" : "center" });
    pick();
    void gridEl.offsetWidth;
    gridEl.classList.remove("no-anim");
  }

  Promise.all([
    get("data/formula.json"),
    get("data/revenue.csv", csv),
    get("data/state-grants.csv", csv)
  ]).then(function (d) {
    hook(d[0]);
    start(arrangements(d[1], d[2]));
  }).catch(function (err) {
    // Without the data the page still reads as an article.
    if (window.console) console.error("Could not load the data files:", err);
  });
})();
