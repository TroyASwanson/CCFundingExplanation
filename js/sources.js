// Builds the Sources section from data/sources.json, so the page and its citations always match.
(function () {
  "use strict";

  var list = document.getElementById("sources-list");
  if (!list || !window.fetch) return;

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text != null) node.textContent = text;
    return node;
  }

  // Dollar amounts on screen are rounded to the nearest million, with exact figures in detail panels.
  function exact(value, unit) {
    if (Array.isArray(value)) return value.map(function (v) { return exact(v, unit); }).join(" → ");
    if (unit === "dollars") {
      return "$" + value.toLocaleString("en-US", { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });
    }
    if (unit === "percent") return value + "%";
    if (unit === "squares of 100") return value + "";
    return value.toLocaleString("en-US") + " " + unit;
  }

  function sourceLabel(s) {
    return [s.publisher, s.table || s.title, s.year].filter(Boolean).join(", ");
  }

  fetch("data/sources.json")
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (doc) {
      var byId = {};
      doc.sources.forEach(function (s) { byId[s.id] = s; });
      list.textContent = "";

      // Figures, in step order
      list.appendChild(el("h3", null, "Every figure"));
      var wrap = el("div", { class: "table-scroll", tabindex: "0", role: "region", "aria-label": "Every figure, scrollable table" });
      var table = el("table", { class: "figures" });
      var head = el("tr");
      ["Step", "Figure", "Value", "Year", "Source"].forEach(function (h) { head.appendChild(el("th", { scope: "col" }, h)); });
      table.appendChild(el("thead")).appendChild(head);
      var body = el("tbody");
      doc.figures.slice().sort(function (a, b) { return a.step[0] - b.step[0]; }).forEach(function (f) {
        var tr = el("tr");
        tr.appendChild(el("td", null, f.step.join(", ")));
        tr.appendChild(el("td", null, f.label + (f.display ? " (shown as " + f.display + ")" : "")));
        tr.appendChild(el("td", { class: "num" }, exact(f.value, f.unit)));
        tr.appendChild(el("td", null, f.year));
        var s = byId[f.source];
        tr.appendChild(el("td", null, sourceLabel(s) + (f.where ? ", " + f.where : "")));
        body.appendChild(tr);
      });
      table.appendChild(body);
      wrap.appendChild(table);
      list.appendChild(wrap);

      // Sources
      list.appendChild(el("h3", null, "Sources"));
      var ul = el("ul", { class: "source-list" });
      doc.sources.forEach(function (s) {
        var li = el("li", { id: "src-" + s.id });
        var name = [s.publisher, s.title].join(", ") + (s.table ? " (" + s.table + ")" : "") + (s.year ? ", " + s.year : "");
        if (s.url) li.appendChild(el("a", { href: s.url, rel: "noopener" }, name));
        else li.appendChild(document.createTextNode(name));
        if (s.checked) li.appendChild(document.createTextNode(". Checked " + s.checked + "."));
        if (s.needed) li.appendChild(el("span", { class: "needed" }, " Needed: " + s.needed));
        ul.appendChild(li);
      });
      list.appendChild(ul);
      list.appendChild(el("p", null, "Data updated " + doc.updated + ". Revenue year " + doc.revenue_year + ", formula year " + doc.formula_year + "."));
    })
    .catch(function () {
      // Leave the no-JavaScript message in place.
    });

  // On the breakout pages the list is folded away. A link to one source opens it first.
  var fold = document.getElementById("all-sources");
  if (fold) {
    var openFor = function (hash) {
      if (/^#src-/.test(hash || "")) {
        fold.open = true;
        var t = document.getElementById(hash.slice(1));
        if (t) t.scrollIntoView();
      }
    };
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#src-"]');
      if (a) { e.preventDefault(); history.replaceState && history.replaceState(null, "", a.getAttribute("href")); openFor(a.getAttribute("href")); }
    });
    window.addEventListener("hashchange", function () { openFor(location.hash); });
  }
})();
