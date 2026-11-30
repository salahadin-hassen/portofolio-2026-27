// Hanging starter-pack card: a rigid card on a very elastic lanyard.
//
// The card is a rigid body (mass, moment of inertia, position, angle). It
// never deforms; it turns only from real torques: the lanyard pulls at the
// clip, gravity acts at the card's centre, and a pointer grab pulls at the
// exact point that was grabbed, so a card held by a corner hangs and twists
// from that corner. The lanyard is a soft elastic band: it pulls only when
// taut (never pushes), sags when slack, is already ~30% stretched by the
// card's weight at rest, thins as it stretches and stiffens hard near its
// limit. Air drag settles everything. Click/tap or Enter flips the card;
// arrow keys swing it. The figure's eyes follow the pointer. The loop sleeps
// when the card is at rest.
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

  var G = 2600;        // gravity, px/s^2
  var SAG = 0.3;       // share of the hang distance that is stretch at rest (higher = stretchier)
  var ZETA = 0.09;     // lanyard damping ratio (low = bouncy)
  var LIMIT = 2.4;     // past this many rest lengths the band stiffens hard
  var AIR = 0.8;       // linear air drag, 1/s
  var AIR2 = 0.0006;   // quadratic air drag, 1/px
  var AIR_ANG = 1.6;   // angular air drag, 1/s
  var KD = 900;        // pointer grab spring, 1/s^2
  var CD = 2 * 0.85 * Math.sqrt(KD); // pointer grab damping
  var SLOT_EM = 1.05;  // slot centre, in em from the card's top edge

  // Layout-derived
  var W = 0, H = 0, I = 1, slotY = 0, by = 0, mode = "";
  var Da = 200, L0 = 140, K = 40, CR = 1;   // rest hang distance, band rest length, stiffness, damping
  // Rigid-body state: centre of mass, velocity, angle, angular velocity
  var cx = 0, cy = 0, vx = 0, vy = 0, th = 0, w = 0;
  var dragging = false, running = false, last = 0, still = 0;
  var gbx = 0, gby = 0, tx = 0, ty = 0;     // grab point (card frame) and pointer target
  var downX = 0, downY = 0, downT = 0, moved = 0;
  var ropeW = [11, 9, 1.2];                 // lanyard stroke widths at rest (edge, strap, stitch)

  function layout() {
    var vw = document.documentElement.clientWidth;
    var sy = window.scrollY;
    var frame = frameEl.getBoundingClientRect();
    var banner = bannerEl.getBoundingClientRect();
    var links = linksEl.getBoundingClientRect();
    var gutter = vw - frame.right;

    var ax, ay, fs, slotRest;
    if (gutter >= 236) {
      // Wide: hang in the right margin, clear of the centred frame.
      mode = "wide"; fs = Math.min(15, (gutter - 40) / 15);
    } else if (vw >= 760 && window.innerHeight >= 560) {
      // (short landscape phones fall through to the compact card)
      // Medium: hang over the banner, between the wordmark and the nav links.
      mode = "mid"; fs = 12;
    } else {
      // Small: hang from under the header, over the banner's right side.
      mode = "small"; fs = 9.5;
    }
    pack.style.fontSize = fs + "px";
    W = pack.offsetWidth;
    H = pack.offsetHeight;
    if (mode !== "wide") {
      // Over the banner the card must hang entirely inside it. It is sized
      // in em, so shrink the font until its height fits.
      var maxH = banner.height - 30;
      if (H > maxH) {
        fs = fs * maxH / H;
        pack.style.fontSize = fs + "px";
        W = pack.offsetWidth;
        H = pack.offsetHeight;
      }
    }
    I = (W * W + H * H) / 12;          // uniform plate, unit mass
    slotY = SLOT_EM * fs;
    by = 0.4 * slotY - H / 2;          // lanyard attachment (inside the clip), card frame

    if (mode === "wide") {
      ax = frame.right + gutter / 2;
      ay = 0;
      // Rest with the card's bottom edge no lower than the banner's.
      slotRest = Math.max(slotY + 40, Math.min(banner.top + sy + 30, banner.bottom + sy - 16 - H + slotY));
    } else if (mode === "mid") {
      ax = Math.max(frame.left + W / 2 + 24, links.left - 40);
      ay = 0;
      slotRest = banner.top + sy + 14 + slotY;
    } else {
      ax = frame.right - W / 2 - 14;
      ay = mainEl.getBoundingClientRect().top + sy; // header bottom, even when the header is stuck
      slotRest = banner.top + sy - ay + 12 + slotY;
    }
    // Same resting position as before; a shorter band is a stiffer band.
    Da = Math.max(24, slotRest - 0.6 * slotY);
    L0 = Da * (1 - SAG);
    K = G / (Da * SAG);
    CR = 2 * ZETA * Math.sqrt(K);

    rig.style.left = ax + "px";
    rig.style.top = ay + "px";
    rig.dataset.mode = mode;
    if (hint) hint.style.top = Da - by + H / 2 + 14 + "px";
  }

  // World offset of a card-frame point (bx, by) at the current angle
  function rot(bx, b) {
    var c = Math.cos(th), s = Math.sin(th);
    return [bx * c - b * s, bx * s + b * c];
  }

  function render() {
    pack.style.transform =
      "translate(" + (cx - W / 2).toFixed(2) + "px," + (cy - H / 2).toFixed(2) + "px) rotate(" + th.toFixed(4) + "rad)";

    var r = rot(0, by), ex = cx + r[0], ey = cy + r[1];
    var d = Math.hypot(ex, ey);
    var qx = ex / 2, qy = ey / 2;
    if (d < L0) qy += Math.sqrt(L0 * L0 - d * d) * 0.55; // slack band sags
    var path = "M0 0Q" + qx.toFixed(1) + " " + qy.toFixed(1) + " " + ex.toFixed(1) + " " + ey.toFixed(1);
    // Volume-conserving: a band stretched to n times its length is 1/sqrt(n) as wide,
    // and its stitching spreads out with it.
    var ratio = Math.max(1, d / L0);
    var thin = Math.max(0.4, 1 / Math.sqrt(ratio));
    for (var i = 0; i < ropeEls.length; i++) {
      ropeEls[i].setAttribute("d", path);
      ropeEls[i].style.strokeWidth = (ropeW[i] * (i === 2 ? 1 : thin)).toFixed(2);
    }
    if (ropeEls[2]) ropeEls[2].style.strokeDasharray = (4 * ratio).toFixed(1) + " " + (4 * ratio).toFixed(1);
  }

  function step(dt) {
    var c = Math.cos(th), s = Math.sin(th);
    var fx = 0, fy = G, tq = 0;

    // Air drag: linear plus quadratic, so fast throws lose speed quickly.
    var sp = Math.hypot(vx, vy), drag = AIR + AIR2 * sp;
    fx -= drag * vx; fy -= drag * vy;

    // Lanyard: tension only, applied at the clip.
    var rx = -by * s, ry = by * c;
    var ex = cx + rx, ey = cy + ry;
    var d = Math.hypot(ex, ey) || 1e-6;
    if (d > L0) {
      var nx = ex / d, ny = ey / d;
      var rv = (vx - w * ry) * nx + (vy + w * rx) * ny;   // stretch rate at the clip
      var T = K * (d - L0) + CR * rv;
      var lim = L0 * LIMIT;
      if (d > lim) T += K * 10 * (d - lim);              // near its limit the band goes stiff
      if (T > 0) {
        fx -= T * nx; fy -= T * ny;
        tq += rx * (-T * ny) - ry * (-T * nx);
      }
    }

    // Pointer grab: a stiff spring pulling the exact point that was grabbed.
    if (dragging) {
      var gx = gbx * c - gby * s, gy = gbx * s + gby * c;
      var Fx = KD * (tx - (cx + gx)) - CD * (vx - w * gy);
      var Fy = KD * (ty - (cy + gy)) - CD * (vy + w * gx);
      fx += Fx; fy += Fy;
      tq += gx * Fy - gy * Fx;
    }

    vx += fx * dt; vy += fy * dt;
    w += (tq / I - AIR_ANG * w - 0.04 * w * Math.abs(w)) * dt;
    cx += vx * dt; cy += vy * dt; th += w * dt;
  }

  function tick(now) {
    var dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    var n = Math.ceil(dt / (1 / 480));
    for (var i = 0; i < n; i++) step(dt / n);
    render();
    var r = rot(0, by);
    var energy = Math.abs(vx) + Math.abs(vy) + Math.abs(w) * 80 +
      Math.abs(cx + r[0]) * 0.5 + Math.abs(cy + r[1] - Da) * 0.5 + Math.abs(Math.sin(th)) * 80;
    still = !dragging && energy < 2.5 ? still + 1 : 0;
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
    th = 0; w = 0; vx = vy = 0;
    cx = 0; cy = Da - by;
    render();
  }

  // An impulse (jx, jy) at card-frame-relative world offset (ox, oy)
  function impulse(jx, jy, ox, oy) {
    vx += jx; vy += jy;
    w += (ox * jy - oy * jx) / I;
  }

  function flip() {
    var on = pack.classList.toggle("is-flipped");
    pack.setAttribute("aria-pressed", on ? "true" : "false");
    w += on ? 1.4 : -1.4;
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
    var p = local(e), dx = p[0] - cx, dy = p[1] - cy;
    var c = Math.cos(th), s = Math.sin(th);
    gbx = dx * c + dy * s; gby = -dx * s + dy * c;   // grabbed point, in the card's frame
    tx = p[0]; ty = p[1];
    dragging = true;
    pack.setPointerCapture(e.pointerId);
    pack.classList.add("is-grabbed");
    wake();
  });

  pack.addEventListener("pointermove", function (e) {
    if (!dragging) {
      // A quick pass of the mouse flicks the card where it was touched.
      if (e.pointerType === "mouse" && !reduce.matches && (e.movementX || e.movementY)) {
        var p = local(e);
        impulse(
          Math.max(-30, Math.min(30, e.movementX * 1.6)),
          Math.max(-30, Math.min(30, e.movementY * 1.6)),
          p[0] - cx, p[1] - cy);
        wake();
      }
      return;
    }
    moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
    var q = local(e);
    tx = q[0]; ty = q[1];
  });

  function release(e) {
    var wasClick = Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && moved < 6 &&
      performance.now() - downT < 400;
    if (dragging) {
      dragging = false;
      pack.classList.remove("is-grabbed");
      var sp = Math.hypot(vx, vy), cap = 3600;
      if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
      w = Math.max(-16, Math.min(16, w));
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
    // Push the card's lower half, so it both swings and twists a little.
    if (key === "ArrowLeft") impulse(-650, 0, 0, H * 0.25);
    else if (key === "ArrowRight") impulse(650, 0, 0, H * 0.25);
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
      impulse(160 * toward, 0, 0, -H * 0.2);
      wake();
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(function () { pack.classList.remove("is-noticing"); }, 1350);
    }
    avatarEl.addEventListener("pointerenter", notice);
    avatarEl.addEventListener("focusin", notice);
  }

  // Mobile browsers fire resize whenever the URL bar shows or hides while
  // scrolling; only a width change moves the anchor, so ignore the rest
  // (otherwise the card re-settles and jiggles on every scroll direction change).
  var resizeTimer, lastVW = document.documentElement.clientWidth;
  window.addEventListener("resize", function () {
    var vw = document.documentElement.clientWidth;
    if (vw === lastVW) return;
    lastVW = vw;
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
      // Let go from just under the anchor with the band slack: the card
      // falls, the band catches it, and it bounces and swings to rest.
      // (Starting above the anchor would have the band yank it over.)
      th = -0.1; w = 0; vx = 0; vy = 0;
      var r0 = rot(0, by);
      cx = 28 - r0[0]; cy = L0 * 0.15 - r0[1];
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
