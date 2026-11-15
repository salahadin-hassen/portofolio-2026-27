// Hanging starter-pack card.
// A point mass on an elastic lanyard (stretchy when taut, slack when not)
// plus a lagging, wobbly card angle. While held, the card chases the pointer
// through a spring, so it lags, overshoots and wobbles; on release it keeps
// that momentum. The card squashes and stretches with the lanyard and skews
// as it swings. Click/tap or Enter flips it; arrow keys swing it. The
// figure's eyes follow the pointer. The loop sleeps when the card rests.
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
  var K = 340;       // lanyard stiffness when taut (low = stretchy)
  var C = 0.55;      // air drag
  var CR = 5;        // damping along the lanyard (low = bouncy)
  var KD = 230;      // pointer spring while held
  var CD = 13;       // pointer spring damping
  var KA = 140;      // card angle spring toward the lanyard direction
  var CA = 4.5;      // card angle damping (low = wobbly)
  var SLOT_EM = 1.05; // slot centre, in em from the card's top edge

  var L = 200, W = 0, slotY = 0, mode = "";
  var px = 0, py = 0, vx = 0, vy = 0, ang = 0, av = 0;
  var dragging = false, running = false, last = 0, still = 0;
  var grabX = 0, grabY = 0, downX = 0, downY = 0, downT = 0, moved = 0;
  var tx = 0, ty = 0, ax = 0;   // drag target and last horizontal acceleration
  var ropeW = [11, 9, 1.2];     // lanyard stroke widths at rest (edge, strap, stitch)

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

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function render() {
    var d = Math.hypot(px, py);
    var stretch = Math.max(0, (d - L) / L);
    // Squash and stretch along the card's length, keeping its area.
    var sy = 1 + stretch * 0.35;
    var radial = d > 1 ? (vx * px + vy * py) / d : 0;
    sy = clamp(sy + clamp(radial / 9000, -0.08, 0.08), 0.86, 1.22);
    var sx = 1 / Math.sqrt(sy);
    var skew = clamp(-av * 2.2, -9, 9);
    pack.style.transform =
      "translate(" + (px - W / 2).toFixed(1) + "px," + (py - slotY).toFixed(1) + "px) rotate(" + ang.toFixed(4) +
      "rad) skewX(" + skew.toFixed(2) + "deg) scale(" + sx.toFixed(3) + "," + sy.toFixed(3) + ")";
    pack.style.transformOrigin = "50% " + slotY + "px";

    var cx = px / 2, cy = py / 2;
    if (d < L) cy += Math.sqrt(L * L - d * d) * 0.5; // slack lanyard sags
    var path = "M0 0Q" + cx.toFixed(1) + " " + cy.toFixed(1) + " " + px.toFixed(1) + " " + (py - slotY * 0.6).toFixed(1);
    var thin = 1 / (1 + stretch * 1.6); // the strap thins as it stretches
    for (var i = 0; i < ropeEls.length; i++) {
      ropeEls[i].setAttribute("d", path);
      ropeEls[i].style.strokeWidth = (ropeW[i] * (i === 2 ? 1 : thin)).toFixed(2);
    }
  }

  function targetAngle() {
    if (py <= 1) return 0;
    var t = -Math.atan2(px, py);
    return Math.max(-1.2, Math.min(1.2, t));
  }

  function step(dt) {
    var fx = -C * vx, fy = G - C * vy;
    var d = Math.hypot(px, py) || 1e-6;
    if (d > L) {
      var nx = px / d, ny = py / d;
      var rv = vx * nx + vy * ny;
      var f = K * (d - L) + CR * rv;
      fx -= f * nx; fy -= f * ny;
    }
    if (dragging) {
      // Chase the pointer through a spring; gravity is mostly cancelled.
      fx += KD * (tx - px) - CD * vx;
      fy += KD * (ty - py) - CD * vy - G * 0.85;
    }
    vx += fx * dt; vy += fy * dt;
    px += vx * dt; py += vy * dt;
    ax = fx;

    // Soft limit: past ~2x the lanyard length it gets very stiff.
    var max = L * 2 + 90, d2 = Math.hypot(px, py);
    if (d2 > max) {
      px *= max / d2; py *= max / d2;
      var out = (vx * px + vy * py) / max;
      if (out > 0) { vx -= out * px / max * 1.6; vy -= out * py / max * 1.6; }
    }

    // The card's angle lags the lanyard and is kicked by sideways acceleration.
    var aa = KA * (targetAngle() - ang) - CA * av - ax * 0.0011;
    av += aa * dt;
    ang += av * dt;
  }

  function tick(now) {
    var dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    var n = Math.ceil(dt / (1 / 240));
    for (var i = 0; i < n; i++) step(dt / n);
    render();
    var energy = Math.abs(vx) + Math.abs(vy) + Math.abs(av) * 60 + Math.abs(targetAngle() - ang) * 60 +
      Math.abs(Math.hypot(px, py) - L - G / K) * 0.5;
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
    px = 0; py = L + G / K; vx = vy = 0; ang = av = 0;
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
    tx = px; ty = py;
    dragging = true;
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
    tx = p[0] - grabX; ty = p[1] - grabY;
    var d = Math.hypot(tx, ty);
    if (d > L) { // gentle resistance past the lanyard's length
      var d2 = L + (d - L) * 0.82;
      tx *= d2 / d; ty *= d2 / d;
    }
  });

  function release(e) {
    var wasClick = Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && moved < 6 &&
      performance.now() - downT < 400;
    if (dragging) {
      dragging = false;
      pack.classList.remove("is-grabbed");
      var sp = Math.hypot(vx, vy), cap = 3200;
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

  // The figure watches the pointer.
  var eyeRaf = 0, eyeX = 0, eyeY = 0;
  function lookAt(x, y) {
    var r = pack.getBoundingClientRect();
    var dx = x - (r.left + r.width * 0.3), dy = y - (r.top + r.height * 0.35);
    var len = Math.hypot(dx, dy) || 1, k = Math.min(1, len / 160);
    pack.style.setProperty("--ex", (dx / len * k).toFixed(2));
    pack.style.setProperty("--ey", (dy / len * k).toFixed(2));
  }
  window.addEventListener("pointermove", function (e) {
    eyeX = e.clientX; eyeY = e.clientY;
    if (eyeRaf || reduce.matches) return;
    eyeRaf = requestAnimationFrame(function () { eyeRaf = 0; lookAt(eyeX, eyeY); });
  }, { passive: true });

  // When the intro photo is hovered or focused, the figure looks over and
  // waves hello, and the card gets a small bounce.
  var avatarEl = document.querySelector(".avatar");
  if (avatarEl) {
    var noticeTimer, lastNotice = 0;
    function notice() {
      if (reduce.matches) return;
      var now = performance.now();
      if (now - lastNotice < 1400) return; // let one wave finish first
      lastNotice = now;
      var a = avatarEl.getBoundingClientRect();
      lookAt(a.left + a.width / 2, a.top + a.height / 2);
      pack.classList.remove("is-noticing");
      void pack.offsetWidth; // restart the wave
      pack.classList.add("is-noticing");
      var toward = a.left + a.width / 2 < pack.getBoundingClientRect().left ? -1 : 1;
      vx += 160 * toward;
      av += 0.9 * -toward;
      wake();
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(function () { pack.classList.remove("is-noticing"); }, 1350);
    }
    avatarEl.addEventListener("pointerenter", notice);
    avatarEl.addEventListener("focusin", notice);
  }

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
