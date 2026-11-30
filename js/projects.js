// Selected work, one project at a time, and the bottom-of-viewport
// progressive blur, which fades out once the footer comes into view.
//
// Modes, set on the section:
//   is-pinned  desktop/tablet: the section pins under the header. Each project
//              fills the stage; each scroll gesture slides the current one out
//              to the left and the next one in from the right. After the last
//              one, the page scrolls on normally.
//   (neither)  phones, reduced motion, or a screen too short: stacked cards.
//              On phones long descriptions are clamped with a "More" toggle.
(function () {
  var section = document.getElementById("projects");
  var pin = section && section.querySelector(".hs-pin");
  var track = section && section.querySelector(".hs-track");
  var blur = document.querySelector(".edge-blur");
  var footer = document.querySelector(".site-footer");
  if (!section || !pin || !track) return;

  var cards = Array.prototype.slice.call(track.querySelectorAll(".pcard"));
  var medias = cards.map(function (c) { return c.querySelector(".pcard-media"); });
  var n = cards.length;
  var countEl = section.querySelector(".hs-count b");
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var mode = "", dist = 0, step = 0, headerH = 64, inPin = false, footerSeen = false;

  var STEP_VH = 0.85;  // scroll distance per project, as a share of the viewport height
  var SNAP_MS = 750;   // duration of one project change
  var QUIET_MS = 180;  // wheel silence that marks the start of a new gesture

  function pad2(k) { return (k < 10 ? "0" : "") + k; }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function setProgress(p, idx) {
    section.style.setProperty("--hs-p", p.toFixed(4));
    if (countEl) countEl.textContent = pad2(idx + 1);
  }

  function updateBlur() {
    if (blur) blur.classList.toggle("is-off", footerSeen || inPin);
  }

  function setMode(m) {
    section.classList.toggle("is-pinned", m === "pinned");
    mode = m;
  }

  function clearCards() {
    cards.forEach(function (c, i) {
      c.style.transform = ""; c.style.opacity = ""; c.style.zIndex = "";
      c.classList.remove("is-away");
      if (medias[i]) medias[i].style.transform = "";
    });
  }

  function layout() {
    var vw = document.documentElement.clientWidth;
    headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 64;
    section.style.height = "";
    clearCards();
    inPin = false;

    if (vw < 760) { setMode(""); updateMore(); updateBlur(); return; }
    if (reduceMq.matches) { setMode(""); updateBlur(); return; }

    setMode("pinned");
    if (pin.offsetHeight > window.innerHeight - headerH) { setMode(""); updateBlur(); return; }

    step = Math.round(window.innerHeight * STEP_VH);
    dist = step * (n - 1);
    section.style.height = pin.offsetHeight + dist + "px";
    onScroll();
  }

  function render(pos) {
    var W = pin.clientWidth;
    cards.forEach(function (c, i) {
      var d = i - pos;                    // 0: on stage, 1: waiting right, -1: gone left
      var a = Math.min(1, Math.abs(d));
      c.style.transform = "translate3d(" + (d * W * 0.9).toFixed(1) + "px,0,0) scale(" +
        (1 - 0.08 * a).toFixed(3) + ") rotate(" + (d * -2.5).toFixed(2) + "deg)";
      c.style.opacity = (1 - a * 0.85).toFixed(3);
      c.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      c.classList.toggle("is-away", Math.abs(d) > 0.5);
      // The image travels a bit further than the text, for depth.
      if (medias[i]) medias[i].style.transform = "translate3d(" + (d * 90).toFixed(1) + "px,0,0)";
    });
  }

  function onScroll() {
    if (mode !== "pinned") return;
    var r = section.getBoundingClientRect();
    var p = dist ? clamp((headerH - r.top) / dist, 0, 1) : 0;
    var pos = p * (n - 1);
    render(pos);
    setProgress(p, Math.round(pos));
    var nowIn = r.top <= headerH + 1 && r.bottom > window.innerHeight * 0.5;
    if (nowIn !== inPin) { inPin = nowIn; updateBlur(); }
  }

  // Phones: add a "More" toggle under descriptions the 3-line clamp cuts off.
  cards.forEach(function (c) {
    var desc = c.querySelector(".pcard-desc");
    if (!desc) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pcard-more";
    btn.setAttribute("aria-expanded", "false");
    btn.textContent = "More \u2193";
    btn.addEventListener("click", function () {
      var open = c.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "Less \u2191" : "More \u2193";
    });
    desc.insertAdjacentElement("afterend", btn);
  });

  function updateMore() {
    cards.forEach(function (c) {
      var desc = c.querySelector(".pcard-desc");
      if (!desc || c.classList.contains("is-open")) return;
      c.classList.toggle("has-more", desc.scrollHeight > desc.clientHeight + 2);
    });
  }

  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; onScroll(); });
  }, { passive: true });

  /* Snapping ------------------------------------------------------------
     While the stage is pinned, each gesture (wheel or trackpad, a swipe on
     a touch screen, arrow/page/space keys) moves exactly one project, so
     the page cannot run past the section before the last project. Ways out
     stay open: scrolling up from the first project, the "Skip projects"
     link, the nav, the scrollbar, and Home/End. */
  var anim = null, lastWheel = 0, holdUntil = 0;

  function startY() { return section.getBoundingClientRect().top + window.scrollY - headerH; }
  function stopY(i) { return startY() + i * step; }
  function nearestIndex() { return clamp(Math.round((window.scrollY - startY()) / step), 0, n - 1); }
  function busy() { return anim !== null || performance.now() < holdUntil; }
  function insideRange(y) { var s0 = startY(); return y >= s0 - 2 && y <= s0 + dist + 2; }

  function animateTo(y) {
    var from = window.scrollY, to = Math.round(y), t0 = performance.now();
    if (anim) cancelAnimationFrame(anim);
    holdUntil = t0 + SNAP_MS;
    (function frame(now) {
      var t = Math.min(1, (now - t0) / SNAP_MS);
      window.scrollTo({ top: from + (to - from) * ease(t), behavior: "instant" });
      anim = t < 1 ? requestAnimationFrame(frame) : null;
    })(t0);
  }

  // One gesture in direction dir (+1 down, -1 up). Returns true if handled
  // here (the caller then cancels the browser's own scroll).
  function gesture(dir, dy) {
    if (mode !== "pinned") return false;
    var y = window.scrollY, s0 = startY(), s1 = s0 + dist;
    // Crossing into the section lands on its first or last project.
    if (dir > 0 && y < s0 - 2) { if (y + dy > s0) { animateTo(s0); return true; } return false; }
    if (dir < 0 && y > s1 + 2) { if (y + dy < s1) { animateTo(s1); return true; } return false; }
    // Inside: open ends release, otherwise step one project.
    if (dir > 0 && y >= s1 - 2) return false;
    if (dir < 0 && y <= s0 + 2) return false;
    var i = nearestIndex();
    var target = dir > 0 ? (y < stopY(i) - 2 ? i : i + 1) : (y > stopY(i) + 2 ? i : i - 1);
    animateTo(stopY(clamp(target, 0, n - 1)));
    return true;
  }

  // Would the browser's own scroll in direction dir stay inside (and so be
  // swallowed while a change is playing or momentum is draining)?
  function blocks(dir) {
    var y = window.scrollY, s0 = startY(), s1 = s0 + dist;
    if (!insideRange(y)) return false;
    return dir > 0 ? y < s1 - 2 : y > s0 + 2;
  }

  window.addEventListener("wheel", function (e) {
    if (mode !== "pinned" || e.ctrlKey) return;     // ctrl+wheel is zoom
    var dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1);
    if (!dy) return;
    var dir = dy > 0 ? 1 : -1, now = performance.now();
    var quiet = now - lastWheel > QUIET_MS;
    lastWheel = now;
    if (busy() || !quiet) {
      // Mid-change, or trackpad momentum from the gesture just handled.
      if (busy() || blocks(dir)) e.preventDefault();
      return;
    }
    if (gesture(dir, dy)) e.preventDefault();
  }, { passive: false });

  // Touch screens wide enough for the pinned stage (tablets)
  var touchY = null;
  window.addEventListener("touchstart", function (e) {
    touchY = e.touches.length === 1 ? e.touches[0].clientY : null;
  }, { passive: true });
  window.addEventListener("touchmove", function (e) {
    if (mode !== "pinned" || touchY === null) return;
    var dy = touchY - e.touches[0].clientY;
    if (busy() || blocks(dy > 0 ? 1 : -1)) e.preventDefault();
  }, { passive: false });
  window.addEventListener("touchend", function (e) {
    if (mode !== "pinned" || touchY === null || busy()) { touchY = null; return; }
    var dy = touchY - e.changedTouches[0].clientY;
    touchY = null;
    if (Math.abs(dy) >= 40) gesture(dy > 0 ? 1 : -1, dy);
  }, { passive: true });

  window.addEventListener("keydown", function (e) {
    if (mode !== "pinned" || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName))) return;
    var dir = 0;
    if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) dir = 1;
    else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) dir = -1;
    if (!dir) return;
    if (busy()) { if (blocks(dir)) e.preventDefault(); return; }
    var dy = e.key.indexOf("Arrow") === 0 ? 40 * dir : window.innerHeight * 0.9 * dir;
    if (gesture(dir, dy)) e.preventDefault();
  });

  // Keyboard: Tab into another project and the stage moves to it.
  track.addEventListener("focusin", function (e) {
    if (mode !== "pinned") return;
    pin.scrollLeft = 0; // the browser may scroll the clipped box itself
    var i = cards.indexOf(e.target.closest(".pcard"));
    if (i >= 0) animateTo(stopY(i));
  });

  var lastW = window.innerWidth, lastH = window.innerHeight, resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      // Mobile browsers resize the viewport height while scrolling; ignore
      // small height-only changes so the section does not jump.
      var w = window.innerWidth, h = window.innerHeight;
      if (w === lastW && Math.abs(h - lastH) < 120) return;
      lastW = w; lastH = h;
      layout();
    }, 150);
  });
  if (reduceMq.addEventListener) reduceMq.addEventListener("change", layout);
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  window.addEventListener("load", layout);

  if (blur && footer && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      footerSeen = entries[0].isIntersecting;
      updateBlur();
    }).observe(footer);
  }
})();
