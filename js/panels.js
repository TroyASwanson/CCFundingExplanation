// Detail panels. Every step's supporting facts are in the page as a <details> element,
// so they read without JavaScript. With JavaScript, each becomes a "More detail" button
// that opens the facts in a panel: beside the cards on desktop, sliding up from the
// bottom on phones. One panel at a time; it closes with the close button, the Esc key,
// a tap outside it, or a swipe down on phones.
(function () {
  "use strict";

  var dialog = document.getElementById("detail");
  if (!dialog || typeof dialog.showModal !== "function") return; // keep the plain <details>

  var titleEl = document.getElementById("detail-title");
  var bodyEl = document.getElementById("detail-body");
  var opener = null;

  function open(step, from) {
    var det = step.querySelector("details.more");
    if (!det) return;
    show(step.querySelector("h1, h2").textContent, det.querySelector(".more-body").cloneNode(true), from);
  }

  function show(title, node, from) {
    var who = from || document.activeElement;
    if (dialog.open) dialog.close();
    titleEl.textContent = title;
    bodyEl.innerHTML = "";
    bodyEl.appendChild(node);
    opener = who;
    dialog.showModal();
    bodyEl.scrollTop = 0;
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener("close", function () {
    dialog.classList.remove("dragging");
    dialog.style.transform = "";
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    opener = null;
  });
  document.getElementById("detail-close").addEventListener("click", close);
  // A click on the backdrop lands on the dialog element itself
  dialog.addEventListener("click", function (e) { if (e.target === dialog) close(); });
  // Links to the Sources section close the panel first
  bodyEl.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (a) close();
  });

  // Swipe down to dismiss on phones
  var startY = null;
  dialog.addEventListener("touchstart", function (e) {
    if (bodyEl.scrollTop > 0 && !e.target.closest(".detail-head")) return;
    startY = e.touches[0].clientY;
  }, { passive: true });
  dialog.addEventListener("touchmove", function (e) {
    if (startY == null) return;
    var dy = e.touches[0].clientY - startY;
    if (dy > 0) { dialog.classList.add("dragging"); dialog.style.transform = "translateY(" + dy + "px)"; }
  }, { passive: true });
  dialog.addEventListener("touchend", function (e) {
    if (startY == null) return;
    var dy = e.changedTouches[0].clientY - startY;
    startY = null;
    dialog.classList.remove("dragging");
    dialog.style.transform = "";
    if (dy > 90) close();
  });

  // Turn each <details> into a "More detail" button
  document.querySelectorAll("details.more").forEach(function (det) {
    var step = det.closest(".step, .hero");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn more-btn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.textContent = "More detail";
    btn.addEventListener("click", function () { open(step, btn); });
    det.parentNode.insertBefore(btn, det);
    det.hidden = true;
  });

  window.Panels = {
    // Open any content in the panel (used for district panels on phones)
    show: show,
    close: close,
    // Open the panel for a colour of squares (step 10: click any colour to learn more)
    openFor: function (cat, from) {
      var info = window.Squares && window.Squares.CATS[cat];
      var step = info && info.panel && document.getElementById(info.panel);
      if (step) open(step, from);
    }
  };
})();
