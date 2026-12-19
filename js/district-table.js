// districts.html: the college-by-college table. Each district's FY2025 operating revenue
// by source (the same five groups as the squares), its students and revenue per student.
// Sorts by any column; choosing a row opens that district on the map above.
(function () {
  "use strict";

  var table = document.getElementById("bd-table");
  if (!table || !window.fetch) return;
  var tbody = table.querySelector("tbody"), tfoot = table.querySelector("tfoot");
  var rows = [], total = null, sortK = "total", sortDir = -1;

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
  function num(v) { return v ? parseFloat(v) : 0; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function millions(v) { return "$" + (v / 1e6).toFixed(1) + "M"; }
  function pct(v) { return v.toFixed(1) + "%"; }

  function build(r, fte, name) {
    var t = num(r.total);
    return {
      no: r.district_no, n: name, total: t, fte: fte,
      property: num(r.local_taxes) / t * 100,
      tuition: (num(r.tuition) + num(r.fees)) / t * 100,
      state: num(r.iccb_grants) / t * 100,
      cpprt: num(r.cpprt) / t * 100,
      other: (num(r.federal) + num(r.other_state) + num(r.other)) / t * 100,
      per: t / fte
    };
  }
  function cells(d) {
    return '<td class="num">' + millions(d.total) + '</td><td class="num">' + pct(d.property) + '</td><td class="num">' + pct(d.tuition) +
      '</td><td class="num">' + pct(d.state) + '</td><td class="num">' + pct(d.cpprt) + '</td><td class="num">' + pct(d.other) +
      '</td><td class="num">' + Math.round(d.fte).toLocaleString("en-US") + '</td><td class="num">$' + Math.round(d.per).toLocaleString("en-US") + "</td>";
  }
  function fill() {
    var sorted = rows.slice().sort(function (x, y) {
      var a = x[sortK], b = y[sortK];
      return (a < b ? -1 : a > b ? 1 : 0) * sortDir;
    });
    tbody.innerHTML = sorted.map(function (d) {
      return '<tr data-no="' + d.no + '"><th scope="row">' + esc(d.n) + "</th>" + cells(d) + "</tr>";
    }).join("");
    tfoot.innerHTML = '<tr><th scope="row">All 39 districts</th>' + cells(total) + "</tr>";
  }

  table.querySelector("thead").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var k = b.dataset.k;
    sortDir = sortK === k ? -sortDir : (k === "n" ? 1 : -1);
    sortK = k;
    fill();
  });
  tbody.addEventListener("click", function (e) {
    var r = e.target.closest("tr");
    if (!r) return;
    Array.prototype.forEach.call(tbody.querySelectorAll("tr.on"), function (x) { x.classList.remove("on"); });
    r.classList.add("on");
    location.hash = "district-" + r.dataset.no; // map.js opens the district
    document.getElementById("map-title").scrollIntoView({ block: "start" });
  });

  Promise.all([get("data/revenue.csv"), get("data/enrollment.csv"), get("data/districts.csv")]).then(function (x) {
    var fte = {}, names = {};
    x[1].forEach(function (r) { fte[r.district_no] = num(r.fy2025); });
    x[2].forEach(function (r) { names[r.district_no] = r.college_name; });
    x[0].forEach(function (r) {
      if (/^\d+$/.test(r.district_no)) rows.push(build(r, fte[r.district_no], names[r.district_no]));
      else total = build(r, fte.total, "All 39 districts");
    });
    fill();
  }).catch(function (err) {
    if (window.console) console.error("Could not load the district table:", err);
  });
})();
