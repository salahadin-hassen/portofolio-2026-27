// Project category tabs (WAI-ARIA tabs pattern) and the bottom-of-viewport
// progressive blur, which fades out once the footer comes into view.
(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".ptabs [role=tab]"));
  var panel = document.getElementById("project-list");
  var cards = panel ? panel.querySelectorAll(".pcard") : [];

  var tabPill = document.querySelector(".ptabs-pill");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function movePill(tab) {
    if (!tabPill) return;
    tabPill.style.width = tab.offsetWidth + "px";
    tabPill.style.transform = "translateX(" + (tab.offsetLeft - 4) + "px)";
  }

  function select(tab, focus, initial) {
    movePill(tab);
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", tab.id);
    var cat = tab.dataset.filter;
    var shown = 0;
    Array.prototype.forEach.call(cards, function (c) {
      c.hidden = c.dataset.cat !== cat;
      c.classList.remove("is-entering");
      if (!c.hidden && !initial && !reduce) {
        // Restart the entrance animation, staggered by position.
        void c.offsetWidth;
        c.style.animationDelay = shown * 70 + "ms";
        c.classList.add("is-entering");
      }
      if (!c.hidden) shown++;
    });
    if (focus) tab.focus();
    // Newly shown card backdrops are drawn on demand.
    if (window.SahelionScenes) window.SahelionScenes.redraw();
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { select(tab, false); });
    tab.addEventListener("keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); select(next, true); }
    });
  });

  var first = tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0];
  if (first) {
    if (tabPill) tabPill.classList.add("no-anim");
    movePill(first);
    requestAnimationFrame(function () { if (tabPill) tabPill.classList.remove("no-anim"); });
    window.addEventListener("resize", function () {
      movePill(tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0]);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () {
      movePill(tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0]);
    });
  }

  var blur = document.querySelector(".edge-blur");
  var footer = document.querySelector(".site-footer");
  if (blur && footer && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      blur.classList.toggle("is-off", entries[0].isIntersecting);
    }).observe(footer);
  }
})();
