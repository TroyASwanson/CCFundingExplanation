// formula.html: a rose chart with one equal-width slice per district. Slice length shows
// what the FY2027 formula recommends (square-root scale, so area matches dollars), and the
// solid part shows what the district actually gets. Hover or tap shows a small pop-up; the
// panel beside the chart (below it on phones) holds the full numbers, including enrollment.
(function () {
  "use strict";

  var svg = document.getElementById("rose");
  if (!svg || !window.fetch) return;
  var panel = document.getElementById("rose-panel"), tip = document.getElementById("rose-tip");
  var table = document.getElementById("rose-table"), tbody = table.querySelector("tbody"), tfoot = table.querySelector("tfoot");
  var NS = "http://www.w3.org/2000/svg";
  var D = [], mode = "base", sel = null, hov = null, sortK = "f", sortDir = -1, focusNo = null;

  function csv(text) {
    var lines = text.trim().split(/\r?\n/), head = lines.shift().split(",");
    return lines.map(function (line) {
      var row = {}, cells = line.split(",");
      head.forEach(function (h, i) { row[h] = cells[i]; });
      return row;
    });
  }
  function get(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }).then(csv);
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function dollars(v) { return "$" + Math.round(v).toLocaleString("en-US"); }
  function millions(v) { return "$" + (v / 1e6).toFixed(1) + " million"; }
  function F(d) { return mode === "base" ? d.fb : d.fb + d.fe; }
  function A(d) { return mode === "base" ? d.ab : d.ab + d.ae; }
  function byNo(no) { for (var i = 0; i < D.length; i++) if (D[i].no === no) return D[i]; return null; }
  function totals() {
    var t = { f: 0, a: 0, fte: 0, fte11: 0 };
    D.forEach(function (d) { t.f += F(d); t.a += A(d); t.fte += d.fte; t.fte11 += d.fte11; });
    return t;
  }

  function arc(r, a0, a1) {
    function p(a) { return (r * Math.sin(a)).toFixed(2) + "," + (-r * Math.cos(a)).toFixed(2); }
    return "M0,0L" + p(a0) + "A" + r + "," + r + " 0 0 1 " + p(a1) + "Z";
  }

  // ------------------------------------------------------------------ the chart
  function draw() {
    // Redrawing replaces the slices, so keep keyboard focus on the same district
    var had = svg.contains(document.activeElement) && document.activeElement.getAttribute("data-no");
    var W = svg.clientWidth || 600, narrow = W < 560;
    var labW = narrow ? 0 : 100;
    var R = Math.max(120, Math.min((W / 2 - labW - 6) / 0.55, 440));
    var rows = D.slice().sort(function (a, b) { return F(b) - F(a); }), max = F(rows[0]), n = rows.length, gap = 0.004;
    // The chart is one Tab stop: only one slice at a time takes focus from the Tab key
    var stop = had ? +had : focusNo !== null ? focusNo : sel !== null ? sel : rows[0].no;
    var g = '<defs><pattern id="rose-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><rect width="3" height="6" fill="#A8E0CB"/></pattern></defs><g>';
    rows.forEach(function (d, i) {
      var f = F(d), a = A(d);
      var a0 = i / n * 2 * Math.PI + gap, a1 = (i + 1) / n * 2 * Math.PI - gap, mid = (a0 + a1) / 2;
      var rf = R * Math.sqrt(f / max), rp = rf * Math.sqrt(a / f);
      var deg = mid * 180 / Math.PI - 90, flip = mid > Math.PI, lr = rf + 6;
      var lab = narrow ? "" : '<text class="lab" transform="rotate(' + (flip ? deg + 180 : deg).toFixed(2) + ") translate(" + (flip ? -lr : lr) + ',0)" text-anchor="' + (flip ? "end" : "start") + '" dominant-baseline="central">' + esc(d.n) + "</text>";
      g += '<g class="w' + (sel === d.no ? " on" : "") + '" data-no="' + d.no + '" tabindex="' + (d.no === stop ? 0 : -1) + '" role="button" aria-label="' + esc(d.full) + ": formula recommends " + dollars(f) + ", actually gets " + dollars(a) + '">' +
        '<path class="hit" d="' + arc(Math.max(rf, R * 0.18), a0, a1) + '" fill="transparent"/>' +
        '<path d="' + arc(rf, a0, a1) + '" fill="url(#rose-hatch)" stroke="#009E73" stroke-width="1"/>' +
        '<path d="' + arc(rp, a0, a1) + '" fill="#009E73"/>' + lab + "</g>";
    });
    svg.innerHTML = svg.querySelector("desc").outerHTML + g + "</g>";
    var bb = svg.querySelector("g").getBBox(), bw = bb.width + 16, k = Math.min(1, W / bw);
    svg.setAttribute("viewBox", (bb.x - 8) + " " + (bb.y - 8) + " " + bw + " " + (bb.height + 16));
    svg.setAttribute("height", Math.round((bb.height + 16) * k));
    svg.classList.toggle("dim", sel !== null);
    if (had) { var back = svg.querySelector('.w[data-no="' + had + '"]'); if (back) back.focus({ preventScroll: true }); }
  }

  // ------------------------------------------------------------------ the panel
  function enrollment(fte, fte11, f, a) {
    var ch = Math.round((fte / fte11 - 1) * 100);
    return "<h3>Enrollment</h3><dl><dt>Full-time-equivalent students, FY2025</dt><dd>" + fte.toLocaleString("en-US") + "</dd>" +
      "<dt>Change since FY2011</dt><dd>" + (ch > 0 ? "+" : "") + ch + "%</dd>" +
      "<dt>Formula recommends per student</dt><dd>" + dollars(f / fte) + "</dd><dt>Actually gets per student</dt><dd>" + dollars(a / fte) + "</dd>" +
      '<dt>Shortfall per student</dt><dd class="gapv">' + dollars((f - a) / fte) + "</dd></dl>";
  }
  function showPanel() {
    var T = totals(), no = sel !== null ? sel : hov;
    var grants = mode === "base" ? "Base operating grants" : "Base operating and equalization grants";
    if (no === null) {
      panel.innerHTML = "<h2>All 39 districts</h2><p class=\"sub\">" + grants + ", FY2027</p>" +
        '<p class="rp-big">' + Math.round(T.a / T.f * 100) + "¢</p><p style=\"margin:0\">actually received for every formula dollar</p>" +
        '<div class="rp-bar"><i style="width:' + (T.a / T.f * 100) + '%"></i></div>' +
        "<dl><dt>Formula recommends</dt><dd>" + dollars(T.f) + "</dd><dt>Actually gets</dt><dd>" + dollars(T.a) + '</dd><dt>Shortfall</dt><dd class="gapv">' + dollars(T.f - T.a) + "</dd></dl>" +
        enrollment(T.fte, T.fte11, T.f, T.a) + '<p class="note">Hover or tap a slice to see one district here.</p>';
      return;
    }
    var d = byNo(no), f = F(d), a = A(d);
    var eq = mode === "both" ? "<dt>Equalization, full</dt><dd>" + dollars(d.fe) + "</dd><dt>Equalization, paid</dt><dd>" + dollars(d.ae) + "</dd>" : "";
    panel.innerHTML = "<h2>" + esc(d.full) + '</h2><p class="sub">District ' + d.no + " · " + Math.round(d.hrs).toLocaleString("en-US") + " funded credit hours · " + grants.toLowerCase() + "</p>" +
      '<p class="rp-big">' + dollars(f - a) + '</p><p style="margin:0">short of what the formula recommends' + (mode === "both" ? " (gets " + Math.round(a / f * 100) + "¢ on the dollar)" : "") + "</p>" +
      '<div class="rp-bar"><i style="width:' + (a / f * 100) + '%"></i></div>' +
      "<dl><dt>Formula recommends</dt><dd>" + dollars(f) + "</dd><dt>Actually gets</dt><dd>" + dollars(a) + "</dd>" + eq +
      "<dt>Share of statewide shortfall</dt><dd>" + ((f - a) / (T.f - T.a) * 100).toFixed(1) + "%</dd></dl>" +
      enrollment(d.fte, d.fte11, f, a) +
      (sel !== null ? '<p style="margin:8px 0 0"><button type="button" class="rp-clear">Back to all districts</button></p>' : "");
    var b = panel.querySelector(".rp-clear");
    if (b) b.addEventListener("click", function () { pick(null); });
  }

  // ------------------------------------------------------------------ the table
  var KEY = {
    n: function (d) { return d.n; }, f: F, a: A, g: function (d) { return F(d) - A(d); },
    c: function (d) { return A(d) / F(d); }, e: function (d) { return d.fte; }, s: function (d) { return (F(d) - A(d)) / d.fte; }
  };
  function fillTable() {
    var T = totals();
    var rows = D.slice().sort(function (x, y) { var a = KEY[sortK](x), b = KEY[sortK](y); return (a < b ? -1 : a > b ? 1 : 0) * sortDir; });
    tbody.innerHTML = rows.map(function (d) {
      var f = F(d), a = A(d);
      return '<tr data-no="' + d.no + '" class="' + (sel === d.no ? "on" : "") + '"><th scope="row">' + esc(d.full) + '</th><td class="num">' + dollars(f) + '</td><td class="num">' + dollars(a) +
        '</td><td class="num">' + dollars(f - a) + '</td><td class="num cc">' + (a / f * 100).toFixed(1) + '¢</td><td class="num">' + d.fte.toLocaleString("en-US") + '</td><td class="num">' + dollars((f - a) / d.fte) + "</td></tr>";
    }).join("");
    tfoot.innerHTML = '<tr><th scope="row">All 39 districts</th><td class="num">' + dollars(T.f) + '</td><td class="num">' + dollars(T.a) + '</td><td class="num">' + dollars(T.f - T.a) +
      '</td><td class="num cc">' + (T.a / T.f * 100).toFixed(1) + '¢</td><td class="num">' + T.fte.toLocaleString("en-US") + '</td><td class="num">' + dollars((T.f - T.a) / T.fte) + "</td></tr>";
    table.classList.toggle("base", mode === "base");
    document.getElementById("rose-tblnote").textContent = (mode === "base" ? "Base operating grants" : "Base operating plus equalization grants") + ", FY2027. Students are FY2025 full-time-equivalent. Select a column heading to sort.";
  }

  // ------------------------------------------------------------------ pop-up and events
  function tipAt(no, x, y) {
    var d = byNo(no);
    tip.innerHTML = "<b>" + esc(d.full) + "</b><span>Should get " + millions(F(d)) + "</span><span>Actually gets " + millions(A(d)) + "</span><span>" + d.fte.toLocaleString("en-US") + " students</span>";
    var w = tip.offsetWidth || 230, h = tip.offsetHeight || 90;
    tip.style.left = Math.max(6, Math.min(x + 14, innerWidth - w - 6)) + "px";
    tip.style.top = (y + 16 + h > innerHeight ? y - h - 12 : y + 16) + "px";
    tip.style.opacity = 1;
  }
  function hideTip() { tip.style.opacity = 0; }
  function pick(no) { sel = no === sel ? null : no; draw(); showPanel(); fillTable(); }
  function render() { draw(); showPanel(); fillTable(); }

  svg.addEventListener("click", function (e) {
    var w = e.target.closest(".w");
    pick(w ? +w.dataset.no : null);
    if (w && sel !== null) tipAt(+w.dataset.no, e.clientX, e.clientY); else hideTip();
  });
  // The arrow keys move between slices in the chart's order, Home and End go to the
  // first and last, and Enter or Space picks one. A focused slice shows in the panel.
  svg.addEventListener("keydown", function (e) {
    var w = e.target.closest(".w");
    if (!w) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      var no = w.dataset.no;
      focusNo = +no;
      pick(+no);
      var again = svg.querySelector('.w[data-no="' + no + '"]');
      if (again) again.focus();
      return;
    }
    var all = Array.prototype.slice.call(svg.querySelectorAll(".w")), i = all.indexOf(w), n = all.length, next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = all[(i + 1) % n];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = all[(i - 1 + n) % n];
    else if (e.key === "Home") next = all[0];
    else if (e.key === "End") next = all[n - 1];
    if (!next) return;
    e.preventDefault();
    all.forEach(function (x) { x.setAttribute("tabindex", x === next ? "0" : "-1"); });
    focusNo = +next.dataset.no;
    next.focus();
  });
  svg.addEventListener("focusin", function (e) {
    var w = e.target.closest(".w");
    if (!w || sel !== null) return;
    svg.classList.add("dim");
    Array.prototype.forEach.call(svg.querySelectorAll(".w"), function (x) { x.classList.toggle("on", x === w); });
    hov = +w.dataset.no;
    showPanel();
  });
  svg.addEventListener("focusout", function (e) {
    if (sel !== null || svg.contains(e.relatedTarget)) return;
    hov = null;
    svg.classList.remove("dim");
    Array.prototype.forEach.call(svg.querySelectorAll(".w.on"), function (x) { x.classList.remove("on"); });
    showPanel();
  });
  svg.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    var w = e.target.closest(".w");
    if (w) tipAt(+w.dataset.no, e.clientX, e.clientY); else hideTip();
  });
  svg.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse") return;
    var w = e.target.closest(".w");
    if (w && sel === null) {
      svg.classList.add("dim");
      Array.prototype.forEach.call(svg.querySelectorAll(".w"), function (x) { x.classList.toggle("on", x === w); });
      hov = +w.dataset.no;
      showPanel();
    }
  });
  svg.addEventListener("pointerleave", function () {
    hideTip();
    hov = null;
    if (sel === null) {
      svg.classList.remove("dim");
      Array.prototype.forEach.call(svg.querySelectorAll(".w.on"), function (x) { x.classList.remove("on"); });
      showPanel();
    }
  });
  window.addEventListener("scroll", hideTip, { passive: true });
  tbody.addEventListener("click", function (e) {
    var r = e.target.closest("tr");
    if (r) { pick(+r.dataset.no); document.getElementById("chart-title").scrollIntoView({ block: "start" }); }
  });
  table.querySelector("thead").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var k = b.dataset.k;
    sortDir = sortK === k ? -sortDir : (k === "n" ? 1 : -1);
    sortK = k;
    fillTable();
  });
  ["m-base", "m-both"].forEach(function (id) {
    document.getElementById(id).addEventListener("click", function () {
      ["m-base", "m-both"].forEach(function (j) { document.getElementById(j).setAttribute("aria-pressed", j === id); });
      mode = id === "m-base" ? "base" : "both";
      render();
    });
  });

  Promise.all([get("data/formula-districts.csv"), get("data/districts.csv"), get("data/enrollment.csv")]).then(function (x) {
    var names = {}, fte = {};
    x[1].forEach(function (r) { names[r.district_no] = r; });
    x[2].forEach(function (r) { fte[r.district_no] = r; });
    D = x[0].filter(function (r) { return /^\d+$/.test(r.district_no); }).map(function (r) {
      return {
        no: +r.district_no, n: names[r.district_no].short_name, full: names[r.district_no].college_name,
        hrs: +r.funded_credit_hours, fb: +r.base_formula, ab: +r.base_actual, fe: +r.equalization_formula, ae: +r.equalization_actual,
        fte: Math.round(+fte[r.district_no].fy2025), fte11: Math.round(+fte[r.district_no].fy2011)
      };
    });
    if (window.innerWidth < 560) document.getElementById("rose-note").textContent += " Tap a slice; the full numbers appear below the chart.";
    render();
    if (window.ResizeObserver) new ResizeObserver(function () { draw(); }).observe(svg);
  }).catch(function (err) {
    if (window.console) console.error("Could not load the formula data:", err);
  });
})();
