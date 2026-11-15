// Hanging starter-pack card.
// A point mass on a springy lanyard (stiff when taut, slack when not) plus a
// lagging card angle. Drag to pull and throw, click/tap or Enter to flip,
// arrow keys to swing. The loop sleeps when the card comes to rest.
(function () {
  var rig = document.querySelector(".pack-rig");
  var pack = rig && rig.querySelector(".pack");
  if (!pack) return;

  var ropeEls = rig.querySelectorAll(".pack-rope path");
  var hint = rig.querySelector(".pack-hint");
  var frameEl = document.querySelector(".frame");
  var bannerEl = document.querySelector(".banner");
  var mainEl = document.querySelector("main");
  var linksEl = document.querySelector(".nav-links");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  var G = 2400;      // gravity, px/s^2
  var K = 900;       // lanyard stiffness when taut
  var C = 0.9;       // air drag
  var CR = 16;       // extra damping along the lanyard (kills bounce)
  var KA = 170;      // card angle spring toward the lanyard direction
  var CA = 8;        // card angle damping
  var SLOT_EM = 1.05; // slot centre, in em from the card's top edge

  var L = 200, W = 0, slotY = 0, mode = "";
  var px = 0, py = 0, vx = 0, vy = 0, ang = 0, av = 0;
  var dragging = false, running = false, last = 0, still = 0;
  var grabX = 0, grabY = 0, downX = 0, downY = 0, downT = 0, moved = 0, lastMoveT = 0;

  function layout() {
    var vw = document.documentElement.clientWidth;
    var sy = window.scrollY;
    var frame = frameEl.getBoundingClientRect();
    var banner = bannerEl.getBoundingClientRect();
    var links = linksEl.getBoundingClientRect();
    var gutter = vw - frame.right;

    var ax, ay, fs;
    if (gutter >= 236) {
      // Wide: hang in the right margin, clear of the centred frame.
      mode = "wide"; fs = Math.min(15, (gutter - 40) / 15);
    } else if (vw >= 760) {
      // Medium: hang over the banner, between the wordmark and the nav links.
      mode = "mid"; fs = 12;
    } else {
      // Small: hang from under the header, over the banner's right side.
      mode = "small"; fs = 9.5;
    }
    pack.style.fontSize = fs + "px";
    W = pack.offsetWidth;
    slotY = SLOT_EM * fs;

    if (mode === "wide") {
      ax = frame.right + gutter / 2;
      ay = 0;
      L = banner.top + sy + 30;
    } else if (mode === "mid") {
      ax = Math.max(frame.left + W / 2 + 24, links.left - 40);
      ay = 0;
      L = banner.top + sy + 14 + slotY;
    } else {
      ax = frame.right - W / 2 - 14;
      ay = mainEl.getBoundingClientRect().top + sy; // header bottom, even when the header is stuck
      L = banner.top + sy - ay + 12 + slotY;
    }
    rig.style.left = ax + "px";
    rig.style.top = ay + "px";
    rig.dataset.mode = mode;
    if (hint) hint.style.top = L + pack.offsetHeight - slotY + 14 + "px";
  }

  function render() {
    pack.style.transform =
      "translate(" + (px - W / 2) + "px," + (py - slotY) + "px) rotate(" + ang + "rad)";
    pack.style.transformOrigin = "50% " + slotY + "px";
    var d = Math.hypot(px, py);
    var cx = px / 2, cy = py / 2;
    if (d < L) cy += Math.sqrt(L * L - d * d) * 0.5; // slack lanyard sags
    var path = "M0 0Q" + cx.toFixed(1) + " " + cy.toFixed(1) + " " + px.toFixed(1) + " " + (py - slotY * 0.6).toFixed(1);
    for (var i = 0; i < ropeEls.length; i++) ropeEls[i].setAttribute("d", path);
  }

  function targetAngle() {
    if (py <= 1) return 0;
    var t = -Math.atan2(px, py);
    return Math.max(-1.2, Math.min(1.2, t));
  }

  function step(dt) {
    if (!dragging) {
      var fx = -C * vx, fy = G - C * vy;
      var d = Math.hypot(px, py) || 1e-6;
      if (d > L) {
        var nx = px / d, ny = py / d;
        var rv = vx * nx + vy * ny;
        var f = K * (d - L) + CR * rv;
        fx -= f * nx; fy -= f * ny;
      }
      vx += fx * dt; vy += fy * dt;
      px += vx * dt; py += vy * dt;

      // Hard stop so a hard throw can't stretch the lanyard forever.
      var max = L * 1.3 + 40, d2 = Math.hypot(px, py);
      if (d2 > max) {
        px *= max / d2; py *= max / d2;
        var out = (vx * px + vy * py) / max;
        if (out > 0) { vx -= out * px / max; vy -= out * py / max; }
      }
    }
    var aa = KA * (targetAngle() - ang) - CA * av;
    av += aa * dt;
    ang += av * dt;
  }

  function tick(now) {
    var dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    var n = Math.ceil(dt / (1 / 240));
    for (var i = 0; i < n; i++) step(dt / n);
    render();
    var energy = Math.abs(vx) + Math.abs(vy) + Math.abs(av) * 60 + Math.abs(targetAngle() - ang) * 60;
    still = !dragging && energy < 2 ? still + 1 : 0;
    if (still > 45) { running = false; return; }
    requestAnimationFrame(tick);
  }

  function wake() {
    if (reduce.matches) { render(); return; }
    if (running) return;
    running = true; still = 0; last = performance.now();
    requestAnimationFrame(tick);
  }

  function rest() {
    px = 0; py = L; vx = vy = 0; ang = av = 0;
    render();
  }

  function flip() {
    var on = pack.classList.toggle("is-flipped");
    pack.setAttribute("aria-pressed", on ? "true" : "false");
    av += on ? 2.5 : -2.5;
    dismissHint();
    wake();
  }

  function dismissHint() {
    if (hint) hint.classList.add("is-hidden");
  }

  function local(e) {
    var r = rig.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  pack.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    downX = e.clientX; downY = e.clientY; downT = performance.now(); moved = 0;
    if (reduce.matches) return;
    var p = local(e);
    grabX = p[0] - px; grabY = p[1] - py;
    dragging = true;
    lastMoveT = downT;
    pack.setPointerCapture(e.pointerId);
    pack.classList.add("is-grabbed");
    wake();
  });

  pack.addEventListener("pointermove", function (e) {
    if (!dragging) {
      // A quick pass of the mouse nudges the card.
      if (e.pointerType === "mouse" && !reduce.matches && e.movementX) {
        vx += Math.max(-30, Math.min(30, e.movementX * 2.5));
        wake();
      }
      return;
    }
    moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
    var p = local(e);
    var tx = p[0] - grabX, ty = p[1] - grabY;
    var d = Math.hypot(tx, ty);
    if (d > L) { // resist past the lanyard's length
      var d2 = L + (d - L) * 0.45;
      tx *= d2 / d; ty *= d2 / d;
    }
    var now = performance.now();
    var dt = Math.max(0.008, (now - lastMoveT) / 1000);
    lastMoveT = now;
    vx = vx * 0.5 + ((tx - px) / dt) * 0.5;
    vy = vy * 0.5 + ((ty - py) / dt) * 0.5;
    px = tx; py = ty;
  });

  function release(e) {
    var wasClick = Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && moved < 6 &&
      performance.now() - downT < 400;
    if (dragging) {
      dragging = false;
      pack.classList.remove("is-grabbed");
      var sp = Math.hypot(vx, vy), cap = 2600;
      if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
      if (moved >= 6) dismissHint();
      wake();
    }
    if (wasClick) flip();
  }
  pack.addEventListener("pointerup", release);
  pack.addEventListener("pointercancel", function () {
    dragging = false;
    pack.classList.remove("is-grabbed");
    wake();
  });

  pack.addEventListener("keydown", function (e) {
    var key = e.key;
    if (key === "Enter" || key === " ") { e.preventDefault(); flip(); return; }
    if (reduce.matches) return;
    if (key === "ArrowLeft") vx -= 700;
    else if (key === "ArrowRight") vx += 700;
    else if (key === "ArrowDown") vy += 900;
    else return;
    e.preventDefault();
    dismissHint();
    wake();
  });

  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      layout();
      if (reduce.matches) rest(); else wake();
    }, 80);
  });

  function start() {
    layout();
    if (reduce.matches) {
      rest();
    } else {
      // Drop in from above the viewport with a little sideways offset.
      var r = rig.getBoundingClientRect();
      px = 70; py = -(r.top + window.scrollY) - pack.offsetHeight - 60;
      vx = 0; vy = 0; ang = -0.3; av = 0;
      render();
      wake();
    }
    rig.classList.add("is-ready");
  }

  start();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { layout(); wake(); });
  }
})();
