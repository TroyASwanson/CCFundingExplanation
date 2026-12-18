// The 100 squares: each one is 1% of operating money. Squares keep their identity between
// steps, so when an arrangement changes they glide to their new places (CSS transitions).
// Plain JavaScript, no libraries. Used by js/story.js.
(function () {
  "use strict";

  // Dark icons on coloured squares (site plan, section 8). 24 x 24 viewBox.
  var ICONS = {
    house: '<path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/>',
    cap: '<path d="M12 4 1 9l11 5 9-4.1V16h2V9z"/><path d="M6 12.6V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.4l-6 2.7z"/>',
    // Built from the district boundaries by scripts/illinois-outline.py
    illinois: '<path transform="translate(4.9 0)" d="M1.0,10.3L1.4,12.0L3.2,13.7L3.7,15.4L4.2,15.1L5.3,15.5L4.5,18.1L5.8,19.0L5.8,19.4L6.1,19.3L7.1,20.1L7.4,21.3L7.1,21.7L7.5,22.7L8.3,23.0L8.1,22.6L8.7,22.0L10.3,22.6L10.2,21.3L11.5,20.9L11.2,20.2L11.9,18.3L11.7,17.9L12.1,17.8L13.2,16.0L12.8,14.3L13.1,13.6L13.1,4.2L12.2,1.8L12.3,1.1L3.7,1.0L5.1,2.6L5.1,3.8L4.2,4.9L2.4,5.3L2.2,6.0L2.7,6.6L2.7,7.3L2.2,8.3L1.3,8.8Z"/>',
    factory: '<path d="M2 21V10l5 3.2V10l5 3.2V10l5 3.2V3h4v18z"/>',
    star: '<path d="m12 2 2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z"/>'
  };

  // One colour per source, used the same way everywhere. Families group the state grants,
  // so a state square can change shade without moving.
  var CATS = {
    // `panel` is the step whose detail panel explains the source (step 10: click a colour)
    property:     { label: "Property taxes",       color: "var(--sq-property)", icon: "house",    family: "property", panel: "step-3" },
    tuition:      { label: "Tuition and fees",     color: "var(--sq-tuition)",  icon: "cap",      family: "tuition",  panel: "step-4" },
    state:        { label: "State grants",         color: "var(--sq-state)",    icon: "illinois", family: "state",    panel: "step-5" },
    base:         { label: "Base operating grant", color: "var(--sq-state)",    icon: "illinois", family: "state",    panel: "step-6" },
    equalization: { label: "Equalization grant",   color: "var(--sq-state-2)",  icon: "illinois", family: "state",    panel: "step-7" },
    otherstate:   { label: "Other state grants",   color: "var(--sq-state-3)",  icon: "illinois", family: "state",    panel: "step-8" },
    statelater:   { label: "Other state grants, coming up", color: "var(--sq-state)", icon: "illinois", family: "state", panel: "step-5" },
    cpprt:        { label: "Replacement tax",      color: "var(--sq-cpprt)",    icon: "factory",  family: "cpprt",    panel: "step-9" },
    other:        { label: "Federal and other",    color: "var(--sq-other)",    icon: "star",     family: "other",    panel: "step-9" },
    empty:        { label: "Other",                color: "transparent",        icon: null,       family: "empty" },
    rounding:     { label: "Not counted (rounding)", color: "transparent",      icon: null,       family: "empty" }
  };

  function svg(icon) {
    return icon ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[icon] + "</svg>" : "";
  }

  // Round shares to whole squares that add up to exactly 100: the source with the largest
  // rounding remainder gets any leftover square (site plan, section 7). Same rule as
  // scripts/check-data.py. `parts` is [[key, amount], ...]; returns {key: squares}.
  function roundTo(total, parts) {
    var sum = parts.reduce(function (s, p) { return s + Math.max(p[1], 0); }, 0);
    var out = {}, rem = [], used = 0;
    parts.forEach(function (p) {
      var raw = Math.max(p[1], 0) / sum * total;
      out[p[0]] = Math.floor(raw);
      used += out[p[0]];
      rem.push([p[0], raw - out[p[0]]]);
    });
    rem.sort(function (a, b) { return b[1] - a[1]; });
    for (var i = 0; i < total - used; i++) out[rem[i][0]] += 1;
    return out;
  }

  function SquareGrid(el) {
    this.el = el;
    this.cols = 10;
    this.cells = [];
    for (var i = 0; i < 100; i++) {
      var cell = document.createElement("div");
      cell.className = "sq";
      cell.innerHTML = '<span class="tile"></span>';
      cell.cat = null;
      el.appendChild(cell);
      this.cells.push(cell);
    }
  }

  // Lay the grid out `cols` squares wide: 10 x 10 on wide screens, 5 x 20 on phones.
  SquareGrid.prototype.setColumns = function (cols) {
    if (cols === this.cols && this.el.style.getPropertyValue("--cols")) return;
    this.cols = cols;
    this.el.style.setProperty("--cols", cols);
    this.el.style.setProperty("--rows", 100 / cols);
    this.el.classList.add("no-anim");
    this.place();
    void this.el.offsetWidth;
    this.el.classList.remove("no-anim");
  };

  SquareGrid.prototype.place = function () {
    var cols = this.cols;
    this.cells.forEach(function (cell) {
      if (cell.slot == null) return;
      cell.style.transform = "translate(" + (cell.slot % cols) * 100 + "%," + Math.floor(cell.slot / cols) * 100 + "%)";
    });
  };

  // Show an arrangement: `want` lists 100 category keys in slot order. `focus` is a list of
  // categories to keep in full colour; the rest fade to gray. Squares that already show the
  // right category stay where they are as far as possible, so only the changes move.
  SquareGrid.prototype.show = function (want, focus) {
    var pool = this.cells.slice(), slots = new Array(100);
    // 1. a square already in this slot with this exact category stays put
    want.forEach(function (c, i) {
      var j = pool.findIndex(function (q) { return q.cat === c && q.slot === i; });
      if (j >= 0) slots[i] = pool.splice(j, 1)[0];
    });
    // 2. otherwise take a square of the same category, then of the same family
    [function (q, c) { return q.cat === c; },
     function (q, c) { return q.cat && CATS[q.cat].family === CATS[c].family; },
     function () { return true; }].forEach(function (match) {
      want.forEach(function (c, i) {
        if (slots[i]) return;
        var j = pool.findIndex(function (q) { return match(q, c); });
        if (j >= 0) slots[i] = pool.splice(j, 1)[0];
      });
    });
    slots.forEach(function (cell, i) {
      var c = want[i], cat = CATS[c];
      cell.slot = i;
      cell.style.setProperty("--sq", cat.color);
      cell.className = "sq sq-" + c + (focus && focus.indexOf(c) < 0 && cat.family !== "empty" ? " dim" : "");
      if (cell.icon !== cat.icon) { cell.firstChild.innerHTML = svg(cat.icon); cell.icon = cat.icon; }
      cell.cat = c;
    });
    this.place();
  };

  window.Squares = { CATS: CATS, svg: svg, roundTo: roundTo, SquareGrid: SquareGrid };
})();
