// Step 15: the district map. Plain outlines with no shading. A district highlights on
// mouse-over, tap or keyboard focus and shows its name; choosing one opens its panel with
// its own 100 squares. A Chicago-area inset and a Find your college list make the small
// districts easy to reach. Boundaries come from data/districts-geo.json.
(function () {
  "use strict";

  var root = document.getElementById("districts");
  if (!root || !window.fetch || !window.Squares) return;
  var S = window.Squares;
  var PHONE = window.matchMedia("(max-width: 899px)");
  var SVGNS = "http://www.w3.org/2000/svg";
  // The Chicago-area box from scripts/geo.py (-88.30 to -87.50 longitude, 41.45 to 42.50
  // latitude), in map units
  var INSET = { x: 244, y: 0, w: 66, h: 108 };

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
  function byNo(rows) {
    var out = {};
    rows.forEach(function (r) { out[r.district_no] = r; });
    return out;
  }
  function num(v) { return v ? parseFloat(v) : 0; }
  function millions(v) { return v < 1e6 ? "$" + Math.round(v / 1e3).toLocaleString("en-US") + " thousand" : "$" + (v / 1e6).toFixed(1) + " million"; }
  function pct(v) { return v.toFixed(1) + "%"; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ------------------------------------------------------------------ one district's panel
  var GROUPS = [
    ["property", "Property taxes", function (r) { return num(r.local_taxes); }],
    ["tuition", "Tuition and fees", function (r) { return num(r.tuition) + num(r.fees); }],
    ["state", "State grants", function (r) { return num(r.iccb_grants); }],
    ["cpprt", "Replacement tax", function (r) { return num(r.cpprt); }],
    ["other", "Federal and other", function (r) { return num(r.federal) + num(r.other_state) + num(r.other); }]
  ];
  var GRANTS = [
    ["base_operating", "Base operating grant"], ["equalization", "Equalization grant"],
    ["small_college", "Small college grant"], ["city_colleges_add_on", "City Colleges of Chicago grant"],
    ["veterans", "Veterans and National Guard"], ["performance", "Performance-based funding"]
  ];

  function sparkline(values) {
    var w = 160, h = 40, max = Math.max.apply(null, values), min = Math.min.apply(null, values);
    var pts = values.map(function (v, i) {
      return (i / (values.length - 1) * (w - 4) + 2).toFixed(1) + "," + (h - 2 - (v - min) / (max - min || 1) * (h - 4)).toFixed(1);
    }).join(" ");
    return '<svg class="spark" viewBox="0 0 ' + w + " " + h + '" aria-hidden="true"><polyline points="' + pts + '"/></svg>';
  }

  function panelFor(id, d, hl) {
    var r = d.revenue[id], g = d.grants[id], t = d.tuition[id], e = d.fte[id], names = d.names[id];
    var total = num(r.total);
    var amounts = GROUPS.map(function (gr) { return [gr[0], gr[2](r)]; });
    var squares = S.roundTo(100, amounts);
    var biggest = amounts.slice().sort(function (a, b) { return b[1] - a[1]; })[0];
    var label = {};
    GROUPS.forEach(function (gr) { label[gr[0]] = gr[1]; });

    var el = document.createElement("div");
    el.className = "district";
    var html = "";
    html += '<p class="district-no">District ' + id + (names.short_name !== names.college_name ? " · " + esc(names.short_name) : "") + "</p>";
    html += '<p class="district-total"><b>' + millions(total) + "</b> in operating revenue, FY2025</p>";
    html += "<p>Largest source: <b>" + label[biggest[0]] + "</b>, " + pct(biggest[1] / total * 100) + " of revenue.</p>";
    html += '<div class="mini-grid" role="img" aria-label="' + GROUPS.map(function (gr) { return gr[1] + " " + squares[gr[0]]; }).join(", ") + ' out of 100 squares"></div>';
    html += '<table class="figures"><thead><tr><th scope="col">Source</th><th scope="col">Squares</th><th scope="col">FY2025</th><th scope="col">Share</th></tr></thead><tbody>';
    amounts.forEach(function (a) {
      var cat = S.CATS[a[0]];
      html += '<tr><th scope="row"><i class="sw sq-' + a[0] + '" style="--sq:' + cat.color + '">' + S.svg(cat.icon) + "</i> " + label[a[0]] + "</th>" +
        '<td class="num">' + squares[a[0]] + '</td><td class="num">' + millions(a[1]) + '</td><td class="num">' + pct(a[1] / total * 100) + "</td></tr>";
    });
    html += "</tbody></table>";
    if (num(r.fees) < 0) html += '<p class="note">ICCB reports negative fees for this district, so tuition and fees are counted together.</p>';

    html += "<" + hl + ">State grants by type, FY2025</" + hl + "><table class=\"figures\"><tbody>";
    GRANTS.forEach(function (k) {
      if (num(g[k[0]]) > 0) html += '<tr><th scope="row">' + k[1] + '</th><td class="num">' + millions(num(g[k[0]])) + "</td></tr>";
    });
    html += '<tr class="total"><th scope="row">Total</th><td class="num">' + millions(num(g.total)) + "</td></tr></tbody></table>";

    html += "<" + hl + ">Tuition and fees</" + hl + "><p><b>$" + num(t.tuition_and_fees_per_credit_hour).toFixed(2).replace(/\.00$/, "") + "</b> per credit hour in FY2025. The average across districts is $" + num(d.tuitionAvg).toFixed(2) + ".</p>";

    var years = Object.keys(e).filter(function (k) { return /^fy\d{4}$/.test(k); });
    var first = num(e[years[0]]), last = num(e[years[years.length - 1]]);
    var change = (last / first - 1) * 100;
    html += "<" + hl + ">Full-time-equivalent students</" + hl + "><p>" + Math.round(first).toLocaleString("en-US") + " in FY" + years[0].slice(2) +
      ", " + Math.round(last).toLocaleString("en-US") + " in FY" + years[years.length - 1].slice(2) +
      " (" + (change >= 0 ? "up " : "down ") + Math.abs(change).toFixed(0) + "%).</p>" +
      sparkline(years.map(function (y) { return num(e[y]); }));

    html += '<p class="src">Sources: <a href="#src-iccb-iv-11-fy2025">Table IV-11</a>, <a href="#src-iccb-iv-7-fy2025">Table IV-7</a>, <a href="#src-iccb-iv-8-fy2025">Table IV-8</a> and <a href="#src-iccb-iv-1-fy2012-fy2025">Table IV-1</a>, ICCB Data Book. Squares are rounded to add up to 100.</p>';
    html += '<p class="share"><a href="#district-' + id + '">Link to this district</a></p>';
    el.innerHTML = html;

    var want = [];
    GROUPS.forEach(function (gr) { for (var i = 0; i < squares[gr[0]]; i++) want.push(gr[0]); });
    var grid = new S.SquareGrid(el.querySelector(".mini-grid"));
    grid.el.classList.add("no-anim");
    grid.setColumns(10);
    grid.show(want);
    return el;
  }

  // ------------------------------------------------------------------ other names people search for
  // Each district's official college names, and the colleges inside the multi-college districts
  var ALIASES = {
    501: ["Kaskaskia College"], 502: ["College of DuPage", "COD"], 503: ["Black Hawk College"], 504: ["Triton College"],
    505: ["Parkland College"], 506: ["Sauk Valley Community College"], 507: ["Danville Area Community College", "DACC"],
    508: ["City Colleges of Chicago", "Harold Washington College", "Harry S Truman College", "Kennedy-King College",
          "Malcolm X College", "Olive-Harvey College", "Richard J. Daley College", "Wilbur Wright College"],
    509: ["Elgin Community College"], 510: ["South Suburban College"], 511: ["Rock Valley College"],
    512: ["William Rainey Harper College", "Harper College"], 513: ["Illinois Valley Community College", "IVCC"],
    514: ["Illinois Central College", "ICC"], 515: ["Prairie State College"], 516: ["Waubonsee Community College"],
    517: ["Lake Land College"], 518: ["Carl Sandburg College"], 519: ["Highland Community College"],
    520: ["Kankakee Community College"], 521: ["Rend Lake College"], 522: ["Southwestern Illinois College", "SWIC"],
    523: ["Kishwaukee College"], 524: ["Moraine Valley Community College"], 525: ["Joliet Junior College", "JJC"],
    526: ["Lincoln Land Community College"], 527: ["Morton College"], 528: ["McHenry County College", "MCC"],
    529: ["Illinois Eastern Community Colleges", "Frontier Community College", "Lincoln Trail College",
          "Olney Central College", "Wabash Valley College"],
    530: ["John A. Logan College"], 531: ["Shawnee Community College"], 532: ["College of Lake County", "CLC"],
    533: ["Southeastern Illinois College"], 534: ["Spoon River College"], 535: ["Oakton College", "Oakton Community College"],
    536: ["Lewis and Clark Community College"], 537: ["Richland Community College"], 539: ["John Wood Community College"],
    540: ["Heartland Community College"]
  };
  // Words that say nothing about which college, so a search ignores them
  var SKIP = { college: 1, colleges: 1, community: 1, of: 1, the: 1, cc: 1, area: 1 };
  function words(t) {
    return String(t).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(function (w) { return w && !SKIP[w]; });
  }
  // Every word of the search must start a word in the name: "harper college", "malcolm x", "jjc"
  function matches(q, name) {
    var have = words(name);
    return q.every(function (w) { return have.some(function (h) { return h.indexOf(w) === 0; }); });
  }

  // ------------------------------------------------------------------ the maps
  function draw(svg, geo, names, focusable) {
    Object.keys(geo.districts).forEach(function (id) {
      var p = document.createElementNS(SVGNS, "path");
      p.setAttribute("d", geo.districts[id].d);
      p.setAttribute("class", "district-shape");
      p.dataset.id = id;
      if (focusable) {
        p.setAttribute("tabindex", "0");
        p.setAttribute("role", "button");
        p.setAttribute("aria-label", names[id].college_name + ", district " + id);
      }
      svg.appendChild(p);
    });
  }

  function start(d) {
    var stateSvg = document.getElementById("map-state"), insetSvg = document.getElementById("map-inset");
    var nameEl = document.getElementById("map-name"), panel = document.getElementById("district-panel");
    draw(stateSvg, d.geo, d.names, true);
    draw(insetSvg, d.geo, d.names, false);
    var box = stateSvg.getBBox();
    stateSvg.setAttribute("viewBox", [Math.floor(box.x) - 2, Math.floor(box.y) - 2, Math.ceil(box.width) + 4, Math.ceil(box.height) + 4].join(" "));
    insetSvg.setAttribute("viewBox", [INSET.x, INSET.y, INSET.w, INSET.h].join(" "));
    // Outline of the enlarged area on the statewide map
    var r = document.createElementNS(SVGNS, "rect");
    r.setAttribute("x", INSET.x); r.setAttribute("y", INSET.y); r.setAttribute("width", INSET.w); r.setAttribute("height", INSET.h);
    r.setAttribute("class", "inset-box");
    stateSvg.appendChild(r);

    var shapes = Array.prototype.slice.call(root.querySelectorAll(".district-shape"));
    var selected = null;
    function mark(id, cls) {
      shapes.forEach(function (p) { p.classList.toggle(cls, p.dataset.id === id); });
    }
    function hover(id) {
      mark(id, "hl");
      nameEl.textContent = id ? d.names[id].college_name : (selected ? d.names[selected].college_name : "Point to or tap a district");
    }
    function choose(id, from) {
      if (!d.names[id]) return;
      selected = id;
      mark(id, "sel");
      if (typeof rove === "function") rove(stateSvg.querySelector('[data-id="' + id + '"]'));
      hover(null);
      var title = d.names[id].college_name;
      var content = panelFor(id, d, PHONE.matches ? "h3" : "h4");
      if (history.replaceState) history.replaceState(null, "", "#district-" + id);
      finderItems.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.id === id); });
      if (PHONE.matches && window.Panels) {
        window.Panels.show(title, content, from);
      } else {
        panel.innerHTML = "";
        var h = document.createElement("h3");
        h.textContent = title;
        panel.appendChild(h);
        panel.appendChild(content);
      }
    }

    root.addEventListener("pointerover", function (e) {
      var p = e.target.closest(".district-shape");
      if (p && e.pointerType === "mouse") hover(p.dataset.id);
    });
    root.addEventListener("pointerout", function (e) {
      if (e.target.closest(".district-shape") && e.pointerType === "mouse") hover(null);
    });
    root.addEventListener("click", function (e) {
      var p = e.target.closest(".district-shape");
      if (p) choose(p.dataset.id, stateSvg.querySelector('[data-id="' + p.dataset.id + '"]'));
    });
    stateSvg.addEventListener("focusin", function (e) { if (e.target.dataset.id) hover(e.target.dataset.id); });
    stateSvg.addEventListener("focusout", function () { hover(null); });
    // The map is one Tab stop. The arrow keys move between districts in A to Z order,
    // Home and End go to the first and last, and Enter or Space opens one.
    var keyOrder = Object.keys(d.names).sort(function (a, b) { return d.names[a].college_name.localeCompare(d.names[b].college_name); })
      .map(function (id) { return stateSvg.querySelector('[data-id="' + id + '"]'); }).filter(Boolean);
    function rove(p) {
      keyOrder.forEach(function (x) { x.setAttribute("tabindex", x === p ? "0" : "-1"); });
    }
    rove(keyOrder[0]);
    stateSvg.addEventListener("keydown", function (e) {
      var p = e.target.closest ? e.target.closest(".district-shape") : null;
      if (!p) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(p.dataset.id, p); return; }
      var i = keyOrder.indexOf(p), n = keyOrder.length, next = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") next = keyOrder[(i + 1) % n];
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = keyOrder[(i - 1 + n) % n];
      else if (e.key === "Home") next = keyOrder[0];
      else if (e.key === "End") next = keyOrder[n - 1];
      if (next) { e.preventDefault(); rove(next); next.focus(); }
    });

    // Find your college
    var input = document.getElementById("finder-input"), list = document.getElementById("finder-list");
    var ids = Object.keys(d.names).sort(function (a, b) { return d.names[a].college_name.localeCompare(d.names[b].college_name); });
    var finderItems = ids.map(function (id) {
      var li = document.createElement("li"), b = document.createElement("button");
      b.type = "button";
      b.dataset.id = id;
      b.setAttribute("aria-pressed", "false");
      b.textContent = d.names[id].college_name;
      b.addEventListener("click", function () { choose(id, b); });
      b.addEventListener("mouseenter", function () { hover(id); });
      b.addEventListener("mouseleave", function () { hover(null); });
      li.appendChild(b);
      list.appendChild(li);
      return b;
    });
    var empty = document.createElement("li");
    empty.className = "finder-empty";
    empty.textContent = "No match. Try another spelling, or pick your district on the map.";
    empty.hidden = true;
    list.appendChild(empty);
    var status = document.createElement("p");
    status.className = "sr-only";
    status.setAttribute("role", "status");
    list.parentNode.appendChild(status);
    input.addEventListener("input", function () {
      var q = words(input.value), shown = 0;
      finderItems.forEach(function (b) {
        var id = b.dataset.id, n = d.names[id], note = b.querySelector(".alias");
        if (note) b.removeChild(note);
        var own = matches(q, n.college_name + " " + n.short_name);
        // A college inside a district, such as Malcolm X College in City Colleges of Chicago
        var alias = own ? null : (ALIASES[id] || []).filter(function (a) { return matches(q, a); })[0];
        var hit = !q.length || own || !!alias;
        b.parentNode.hidden = !hit;
        if (hit) shown++;
        if (alias && words(alias).join(" ") !== words(n.college_name).join(" ")) {
          var span = document.createElement("span");
          span.className = "alias";
          span.textContent = alias;
          b.appendChild(span);
        }
      });
      empty.hidden = shown > 0;
      status.textContent = q.length ? (shown ? shown + (shown === 1 ? " college" : " colleges") + " found" : "No match") : "";
    });

    // A shared link such as #district-508 opens that district
    var m = location.hash.match(/^#district-(\d{3})$/);
    if (m) {
      choose(m[1]);
      (document.getElementById("step-15") || root).scrollIntoView();
    }
    window.addEventListener("hashchange", function () {
      var m2 = location.hash.match(/^#district-(\d{3})$/);
      if (m2) choose(m2[1]);
    });
  }

  Promise.all([
    get("data/districts-geo.json"),
    get("data/districts.csv", csv),
    get("data/revenue.csv", csv),
    get("data/state-grants.csv", csv),
    get("data/tuition.csv", csv),
    get("data/enrollment.csv", csv)
  ]).then(function (x) {
    var tuition = byNo(x[4]);
    start({
      geo: x[0], names: byNo(x[1]), revenue: byNo(x[2]), grants: byNo(x[3]),
      tuition: tuition, tuitionAvg: tuition.average.tuition_and_fees_per_credit_hour, fte: byNo(x[5])
    });
  }).catch(function (err) {
    if (window.console) console.error("Could not load the district data:", err);
  });
})();
