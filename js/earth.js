// Footer horizon: a rotating, dithered pixel Earth.
// Layers: twinkling stars, an occasional shooting star, the planet (land,
// clouds, night-side city lights), an atmosphere halo, and a satellite on a
// dotted orbit arc. The cursor moves the sun across the sky. Renders at one
// canvas pixel per cell (~15 fps, only while visible); static when the
// visitor prefers reduced motion.
(function () {
  var horizon = document.querySelector(".horizon");
  var canvas = horizon && horizon.querySelector(".horizon-canvas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var sat = horizon.querySelector(".satellite");
  var orbit = horizon.querySelector(".orbit circle");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var CELL = 4;
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  // Dark theme: the unlit side is transparent and the atmosphere fades out
  // through near-black, both melting into the dark page.
  var PAL_DARK = [null].concat(["#0f262c", "#173f49", "#245f6d", "#3f8696", "#74b2bd", "#b4dbdc"].map(rgb));
  var HALO_DARK = ["#0f262c", "#173f49", "#245f6d", "#3f8696"].map(rgb);
  // Light theme: a solid night side (transparent pixels would speckle white)
  // and an atmosphere that fades out through pale teal into the light page.
  var PAL_LIGHT = [rgb("#0b1f24")].concat(PAL_DARK.slice(1));
  var HALO_LIGHT = ["#d2e4e4", "#a8cdd2", "#74acb6", "#3f8696"].map(rgb);
  var PAL = PAL_DARK, HALO = HALO_DARK;
  var CITY = ["#f3c58f", "#d98a72", "#ffe9c4"].map(rgb);
  var STAR_HI = rgb("#e6f1ee"), STAR_LO = rgb("#6f8a8c");
  // Stars read as dust on a light page, so they only show in the dark theme.
  var lightTheme = false;
  function setTheme(t) {
    lightTheme = t === "light";
    PAL = lightTheme ? PAL_LIGHT : PAL_DARK;
    HALO = lightTheme ? HALO_LIGHT : HALO_DARK;
  }
  setTheme(document.documentElement.dataset.theme);
  document.addEventListener("themechange", function (e) {
    setTheme(e.detail.theme);
    if (reduce && cols) render(0); // no animation loop to pick the change up
  });
  var TRAIL = ["#2c4a52", "#5f8f98", "#a9d3d6", "#f2fbfa"].map(rgb);

  function hash(x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi), b = hash(xi + 1, yi);
    var c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct) {
    var s = 0, amp = 0.5;
    for (var i = 0; i < oct; i++) { s += amp * noise(x, y); x *= 2; y *= 2; amp *= 0.5; }
    return s;
  }

  var cols = 0, rows = 0, cx = 0, cy = 0, R = 0, cssX = 1, cssY = 1;
  var img, data, kind, nzA, lonA, latA, dxA, dyA, haloA, stars;
  var t = 0, sunX = -0.5, sunTarget = -0.5, shoot = null, nextShoot = 2.5;

  function setup() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    var c = Math.ceil(w / CELL), r = Math.ceil(h / CELL);
    if (!c || !r) return false;
    cols = c; rows = r;
    cssX = w / cols; cssY = h / rows;
    canvas.width = cols; canvas.height = rows;
    img = ctx.createImageData(cols, rows);
    data = img.data;

    var capTop = rows * 0.32, cap = rows - capTop;
    var half = Math.min(cols, 1040 / CELL) * 0.47;
    R = (half * half + cap * cap) / (2 * cap);
    cx = cols / 2; cy = capTop + R;

    var n = cols * rows;
    kind = new Uint8Array(n);
    nzA = new Float32Array(n); lonA = new Float32Array(n); latA = new Float32Array(n);
    dxA = new Float32Array(n); dyA = new Float32Array(n); haloA = new Float32Array(n);
    stars = [];
    var HALO_W = 0.045;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var i = y * cols + x;
        var dx = (x + 0.5 - cx) / R, dy = (y + 0.5 - cy) / R;
        var d = Math.sqrt(dx * dx + dy * dy);
        dxA[i] = dx; dyA[i] = dy;
        if (d <= 1) {
          kind[i] = 1;
          var nz = Math.sqrt(1 - d * d);
          nzA[i] = nz;
          lonA[i] = Math.atan2(dx, nz);
          latA[i] = Math.asin(-dy);
        } else if (d < 1 + HALO_W) {
          kind[i] = 2;
          haloA[i] = 1 - (d - 1) / HALO_W;
        } else if (hash(x * 0.73, y * 1.31) > 0.993) {
          stars.push([i, hash(x, y) * 6.28, 0.6 + hash(y, x) * 2.2, hash(x + 3, y) > 0.7]);
        }
      }
    }

    if (orbit) {
      orbit.setAttribute("cx", (cx * cssX).toFixed(1));
      orbit.setAttribute("cy", (cy * cssY).toFixed(1));
      orbit.setAttribute("r", (R * 1.09 * cssX).toFixed(1));
    }
    return true;
  }

  function put(i, col) {
    var o = i * 4;
    data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = 255;
  }

  function render(dt) {
    t += dt;
    sunX += (sunTarget - sunX) * Math.min(1, dt * 2.5);
    var L0 = sunX, L1 = -0.6, L2 = 0.62;
    var ln = Math.sqrt(L0 * L0 + L1 * L1 + L2 * L2);
    L0 /= ln; L1 /= ln; L2 /= ln;
    var rot = t * 0.035;
    var drift = t * 0.012;
    data.fill(0);

    var n = cols * rows;
    for (var i = 0; i < n; i++) {
      var k = kind[i];
      if (k === 0) continue;
      var x = i % cols, y = (i / cols) | 0;
      var th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      var dx = dxA[i], dy = dyA[i];

      if (k === 2) {
        var face = Math.max(0, dx * L0 + dy * L1 + 0.35);
        var hv = haloA[i] * (0.35 + 0.75 * face) * HALO.length;
        var hb = Math.floor(hv);
        var hi = hb + (hv - hb > th ? 1 : 0) - 1;
        if (hi >= 0) put(i, HALO[Math.min(HALO.length - 1, hi)]);
        continue;
      }

      var nz = nzA[i];
      var lon = lonA[i] + rot, lat = latA[i];
      var light = Math.max(0, dx * L0 + dy * L1 + nz * L2);
      var land = fbm(lon * 2.6 + 4.1, lat * 3.4 + 1.7, 4) > 0.56;
      var cloud = Math.max(0, fbm(lon * 5 + 9.3 + drift, lat * 9 + 2.2, 3) - 0.55) * 2.2;

      if (light < 0.07 && land && cloud < 0.12) {
        var cl = hash(Math.floor(lon * 70), Math.floor(lat * 70));
        if (cl > 0.88) { put(i, CITY[cl > 0.97 ? 2 : cl > 0.93 ? 0 : 1]); continue; }
      }

      var rim = Math.pow(1 - nz, 4) * 0.55;
      var fall = (y / rows) * 0.22;
      var b = light * 0.9 - 0.04 + (land ? -0.13 : 0) + cloud * 0.4 * (0.3 + light) + rim * (0.3 + light) - fall;
      b = b < 0 ? 0 : b > 1 ? 1 : b;
      var level = b * (PAL.length - 1);
      var base = Math.floor(level);
      var idx = Math.min(PAL.length - 1, base + (level - base > th ? 1 : 0));
      if (PAL[idx]) put(i, PAL[idx]);
    }

    // Stars twinkle on their own clocks.
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      var tw = 0.5 + 0.5 * Math.sin(t * st[2] + st[1]);
      if (tw > 0.3 && !lightTheme) put(st[0], st[3] && tw > 0.75 ? STAR_HI : STAR_LO);
    }

    // Occasional shooting star across the open sky.
    if (!reduce) {
      if (!shoot && t > nextShoot) {
        shoot = { x: cols * (0.1 + Math.random() * 0.5), y: rows * (0.04 + Math.random() * 0.14),
                  vx: cols * (0.45 + Math.random() * 0.25), vy: rows * 0.18, life: 0 };
      }
      if (shoot) {
        shoot.life += dt;
        var sx = shoot.x + shoot.vx * shoot.life, sy = shoot.y + shoot.vy * shoot.life;
        var len = 9, fade = Math.min(1, (0.9 - shoot.life) * 3);
        for (var q = 0; q < len; q++) {
          var px = Math.round(sx - (shoot.vx / cols) * q * 2.2), py = Math.round(sy - (shoot.vy / cols) * q * 2.2);
          if (px < 0 || py < 0 || px >= cols || py >= rows) continue;
          var j = py * cols + px;
          if (kind[j] !== 0) continue;
          var tc = Math.floor((1 - q / len) * fade * TRAIL.length);
          if (tc > 0) put(j, TRAIL[Math.min(TRAIL.length - 1, tc)]);
        }
        if (shoot.life > 0.9) { shoot = null; nextShoot = t + 5 + Math.random() * 9; }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Satellite along the orbit arc, nose following the tangent.
    if (sat) {
      var phase = reduce ? 0.62 : (t * 0.018) % 1;
      var ang = -Math.PI * (0.9 - 0.8 * phase);
      var rr = R * 1.09;
      var X = (cx + Math.cos(ang) * rr) * cssX, Y = (cy + Math.sin(ang) * rr) * cssY;
      var edge = Math.min(phase, 1 - phase);
      sat.style.opacity = reduce ? 1 : Math.min(1, edge * 12).toFixed(2);
      sat.style.transform = "translate(" + X.toFixed(1) + "px," + Y.toFixed(1) + "px) rotate(" + (ang + Math.PI / 2).toFixed(3) + "rad)";
    }
  }

  // Run only while the horizon is on screen.
  var visible = false, raf = 0, last = 0, acc = 0;
  function loop(now) {
    raf = 0;
    if (!visible) return;
    var dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    acc += dt;
    if (acc >= 1 / 15) { render(acc); acc = 0; }
    raf = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (raf || reduce) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  if (setup()) render(0);
  horizon.classList.add("is-live");

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) startLoop();
    }, { rootMargin: "100px" }).observe(horizon);
  }

  var lastW = canvas.clientWidth;
  function onResize() {
    if (canvas.clientWidth === lastW && canvas.width) return;
    lastW = canvas.clientWidth;
    if (setup()) render(0);
  }
  if ("ResizeObserver" in window) new ResizeObserver(onResize).observe(canvas);
  else window.addEventListener("resize", onResize);

  // The cursor moves the sun; it eases back when the pointer leaves.
  horizon.addEventListener("pointermove", function (e) {
    var r = horizon.getBoundingClientRect();
    sunTarget = ((e.clientX - r.left) / r.width - 0.5) * 1.9;
    if (reduce) { sunX = sunTarget; render(0); }
  });
  horizon.addEventListener("pointerleave", function () {
    sunTarget = -0.5;
    if (reduce) { sunX = sunTarget; render(0); }
  });
})();
