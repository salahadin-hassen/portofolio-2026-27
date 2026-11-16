// Pixel scenes: dithered landscapes drawn into canvases.
// Used by the hero banner (.banner-canvas) and project-card backdrops
// (canvas[data-scene]). Each layer picks from a small colour ramp and is
// ordered-dithered, matching the footer Earth. Canvases redraw only when
// their width changes.
(function () {
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function ramp(list) { return list.map(rgb); }

  var SNOW = ramp(["#9a8fa8", "#c9c0d0", "#e9e2e6"]);
  var TRAIL = ramp(["#7a5a76", "#d98a72", "#f3c58f", "#fff1d8"]);
  var MOON = ramp(["#6f6f86", "#b9b3c0", "#ece6dc"]);
  var CLOUD = ramp(["#c9dde8", "#e4eef3", "#f7fbfc"]);
  var SUN = ramp(["#ffc94d", "#ffdd85", "#fff3c9"]);
  var SUN_HALO = rgb("#fbf1cf");
  var SMOKE = ramp(["#a9bccb", "#d4e0e8", "#eef4f8", "#ffffff"]);

  var PRESETS = {
    dusk: {
      sky: ramp(["#0a1a20", "#0f2830", "#183946", "#2c435a", "#4c4c6a", "#7a5a76", "#ad6b77", "#d98a72", "#efb680"]),
      far: ramp(["#3c3a57", "#4e4766", "#625674", "#7a6680", "#94798a"]),
      mid: ramp(["#132530", "#1a2f3c", "#243a4a", "#33475a"]),
      near: ramp(["#08130f", "#0c1a16", "#11231d", "#18302a"]),
      stars: true, glow: 0.32
    },
    night: {
      sky: ramp(["#040c14", "#06111c", "#0a1826", "#0e2031", "#13293d", "#19324a", "#203b56", "#294563", "#335070"]),
      far: ramp(["#16202f", "#1b2738", "#212e42", "#28364c", "#2f3f56"]),
      mid: ramp(["#0c1820", "#101e28", "#152530", "#1b2c38"]),
      near: ramp(["#050c0b", "#081110", "#0c1715", "#111e1b"]),
      stars: true, glow: 0.12
    },
    dawn: {
      sky: ramp(["#1a2440", "#2b3556", "#47496c", "#6b5f7f", "#946f85", "#c08486", "#e3a487", "#f4c595", "#f9dfb0"]),
      far: ramp(["#5a5a7c", "#6d6a88", "#837a93", "#9a8b9e", "#b19caa"]),
      mid: ramp(["#2a3448", "#323d52", "#3b475d", "#465269"]),
      near: ramp(["#0f1a1c", "#142224", "#1a2b2c", "#213535"]),
      stars: true, glow: 0.4
    },
    day: {
      sky: ramp(["#2f6f9e", "#3b7fae", "#4b8fbc", "#5e9fc7", "#74afd1", "#8bbfdb", "#a3cde3", "#bcdbea", "#d4e7ef"]),
      far: ramp(["#5f7f9a", "#6f8ea7", "#829db3", "#95acbf", "#a8bbcb"]),
      mid: ramp(["#2f4f5a", "#365866", "#3e6272", "#476c7e"]),
      near: ramp(["#12301f", "#183a26", "#1f462e", "#285237"]),
      stars: false, glow: 0.2
    },
    // Bright midday for the light theme's hero: the opposite of dusk.
    noon: {
      sky: ramp(["#3a8bcf", "#4796d4", "#56a1da", "#68addf", "#7db9e4", "#94c6ea", "#abd3ef", "#c3e0f3", "#dcedf6"]),
      far: ramp(["#86a5c2", "#96b2cc", "#a7bfd6", "#b8cce0", "#c9d9e9"]),
      mid: ramp(["#467e8a", "#4f8995", "#5994a0", "#64a0ab"]),
      near: ramp(["#1d5a35", "#25693e", "#2e7848", "#3a8853"]),
      snow: ramp(["#c6d6e3", "#e8f0f6", "#ffffff"]),
      trail: SMOKE,
      stars: false, glow: 0, clouds: 0.43, birds: true
    }
  };

  function hash(x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }
  function noise1(x, seed) {
    var i = Math.floor(x), f = x - i;
    var u = f * f * (3 - 2 * f);
    return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u;
  }
  function fbm1(x, seed) {
    var s = 0, a = 0.5;
    for (var k = 0; k < 5; k++) { s += a * noise1(x, seed + k * 17); x *= 2; a *= 0.5; }
    return s;
  }
  function ridged(x, seed) {
    var s = 0, a = 0.55;
    for (var k = 0; k < 4; k++) { s += a * (1 - Math.abs(2 * noise1(x, seed + k * 31) - 1)); x *= 2.1; a *= 0.5; }
    return s;
  }
  // Clouds: blend noise rows smoothly so they read as puffs, not stripes.
  function cloud2(u, y, seed) {
    var by = y / 5, i = Math.floor(by), f = by - i;
    f = f * f * (3 - 2 * f);
    return fbm1(u + seed, 300 + i) * (1 - f) + fbm1(u + seed, 301 + i) * f;
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function pick(r, t, x, y) {
    var level = clamp01(t) * (r.length - 1);
    var base = Math.floor(level);
    var th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
    return r[Math.min(r.length - 1, base + (level - base > th ? 1 : 0))];
  }

  // opts: preset, peak (0..1 x of the big peak), rocket, moon, sun, seed, cell
  function paint(canvas, opts) {
    var P = PRESETS[opts.preset] || PRESETS.dusk;
    var CELL = opts.cell || 3;
    var seed = opts.seed || 0;
    var peakU = opts.peak == null ? 0.52 : opts.peak;
    var ctx = canvas.getContext("2d");
    var cols = Math.ceil(canvas.clientWidth / CELL);
    var rows = Math.ceil(canvas.clientHeight / CELL);
    if (!cols || !rows) return;
    if (canvas.width === cols && canvas.height === rows) return;
    canvas.width = cols;
    canvas.height = rows;
    var img = ctx.createImageData(cols, rows);
    var data = img.data;

    var far = [], mid = [], near = [];
    for (var x = 0; x < cols; x++) {
      var u = x / cols;
      var peak = 0.34 * Math.exp(-Math.pow((u - peakU) / 0.11, 2));
      far[x] = 0.6 - 0.16 * ridged(u * 3.2, 3 + seed) - peak;
      mid[x] = 0.74 - 0.12 * fbm1(u * 4.5 + 2, 41 + seed);
      near[x] = 0.88 - 0.1 * fbm1(u * 6 + 9, 77 + seed);
    }

    var moonX = (opts.moonX || 0.84) * cols, moonY = 0.22 * rows, moonR = Math.max(5, rows * 0.085);
    var sunX = peakU * cols, sunY = 0.56 * rows;
    // Midday sun sits where the dusk moon would be.
    var discX = (opts.moonX || 0.82) * cols, discY = 0.24 * rows, discR = Math.max(5, rows * 0.075);
    var snowR = P.snow || SNOW, trailR = P.trail || TRAIL, cloudT = P.clouds || 0.42;

    for (var y = 0; y < rows; y++) {
      var v = y / rows;
      for (x = 0; x < cols; x++) {
        var gx = (x - sunX) / rows, gy = (y - sunY) / rows;
        var glow = Math.exp(-(gx * gx * 1.2 + gy * gy * 4) * 3.2) * P.glow;
        var c = pick(P.sky, Math.pow(v / 0.74, 1.25) + glow, x, y);

        if (P.stars) {
          var hs = hash(x * 1.7 + seed, y * 2.3);
          if (v < 0.5 && hs > 0.993 - v * 0.004) c = hs > 0.998 ? [236, 244, 240] : [140, 166, 170];
        } else {
          // Soft pixel clouds for daytime scenes.
          var cl = cloud2(x / cols * 7, y, seed) - Math.abs(v - 0.26) * 2.4;
          if (v < 0.5 && cl > cloudT) c = pick(CLOUD, (cl - cloudT) * 5, x, y);
        }

        if (opts.sun) {
          var sdx = x - discX, sdy = y - discY;
          var sd = Math.sqrt(sdx * sdx + sdy * sdy);
          if (sd < discR) {
            c = pick(SUN, 1 - sd / discR * 0.9 + (-sdx - sdy) / (discR * 6), x, y);
          } else if (sd < discR * 2.8) {
            // Dithered halo that thins out with distance.
            var hv = 1 - (sd - discR) / (discR * 1.8);
            if (hv * hv > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) c = SUN_HALO;
          }
        }

        if (opts.moon) {
          var mdx = x - moonX, mdy = y - moonY;
          if (mdx * mdx + mdy * mdy < moonR * moonR) {
            var sx = x - (moonX + moonR * 0.45), sy = y - (moonY - moonR * 0.2);
            if (sx * sx + sy * sy > moonR * moonR * 0.9) c = pick(MOON, 0.55 + (-mdx - mdy) / (moonR * 2.4), x, y);
          }
        }

        if (v > far[x]) {
          var depth = (v - far[x]) / 0.28;
          c = pick(P.far, 0.15 + depth * 0.85 + (x / cols > peakU ? -0.12 : 0.05), x, y);
          if (v < far[x] + 0.05 + 0.04 * hash(x, 9) && far[x] < 0.36) c = pick(snowR, 1 - depth * 3 + (x / cols < peakU ? 0.2 : -0.25), x, y);
        }
        if (v > mid[x]) c = pick(P.mid, 0.85 - (v - mid[x]) * 5, x, y);
        if (v > near[x]) c = pick(P.near, 0.7 - (v - near[x]) * 6, x, y);

        var o = (y * cols + x) * 4;
        data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
      }
    }

    function put(px, py, col) {
      px = Math.round(px); py = Math.round(py);
      if (px < 0 || py < 0 || px >= cols || py >= rows) return;
      var o = (py * cols + px) * 4;
      data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2];
    }

    if (opts.rocket) {
      var padX = Math.round(0.27 * cols);
      var padY = mid[padX] * rows;
      var tipX = 0.37 * cols, tipY = 0.14 * rows;
      var trail = [];
      for (var s = 0; s <= 1; s += 1 / 120) trail.push([padX + (tipX - padX) * s * s, padY + (tipY - padY) * s, s]);

      for (var i = 0; i < trail.length; i++) {
        var p = trail[i], k = p[2];
        var r = 0.6 + (1 - k) * 3.2;
        for (var oy = -Math.ceil(r); oy <= Math.ceil(r); oy++) {
          for (var ox = -Math.ceil(r); ox <= Math.ceil(r); ox++) {
            var dd = Math.sqrt(ox * ox + oy * oy) / r;
            if (dd > 1) continue;
            var qx = Math.round(p[0] + ox), qy = Math.round(p[1] + oy);
            if (qy >= mid[Math.max(0, Math.min(cols - 1, qx))] * rows) continue;
            put(qx, qy, pick(trailR, (1 - dd) * (0.35 + k * 0.75), qx, qy));
          }
        }
      }
      var a = trail[trail.length - 1], b = trail[trail.length - 4];
      var ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
      for (var t = 0; t < 5; t++) put(a[0] + Math.cos(ang) * t, a[1] + Math.sin(ang) * t, [236, 240, 236]);
      put(a[0] + Math.cos(ang) * 5, a[1] + Math.sin(ang) * 5, [214, 72, 59]);
      for (var ty = 0; ty < Math.max(8, rows * 0.09); ty++) {
        put(padX - 3, padY - ty, [16, 30, 38]);
        if (ty % 2 === 0) put(padX - 2, padY - ty, [16, 30, 38]);
      }
    }

    // A few birds in daytime skies, in place of stars.
    if (P.birds) {
      var flock = [[0.6, 0.2], [0.64, 0.16], [0.67, 0.23], [0.12, 0.3], [0.155, 0.26]];
      var wing = Math.max(2, Math.round(rows * 0.012));
      flock.forEach(function (b) {
        var bx = b[0] * cols, by = b[1] * rows;
        for (var w = 1; w <= wing; w++) {
          put(bx - w, by - Math.ceil(w / 2), [38, 58, 72]);
          put(bx + w, by - Math.ceil(w / 2), [38, 58, 72]);
        }
        put(bx, by, [38, 58, 72]);
      });
    }

    // Pine trees along the near ridge.
    var dark = P.near[0], lit = P.near[3];
    for (x = 2; x < cols; x += 3 + Math.floor(hash(x + seed, 5) * 6)) {
      if (hash(x + seed, 13) < 0.35) continue;
      var base = near[x] * rows + 2;
      var hgt = rows * (0.07 + hash(x + seed, 21) * 0.1);
      for (var yy = 0; yy < hgt; yy++) {
        var half = Math.floor((yy / hgt) * hgt * 0.32 * (0.75 + 0.25 * ((yy % 4) / 3)));
        for (var xx = -half; xx <= half; xx++) {
          put(x + xx, base - hgt + yy, xx < -half / 2 && yy % 3 === 0 ? lit : dark);
        }
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  function optsFrom(canvas) {
    var d = canvas.dataset;
    return {
      preset: d.scene || "dusk",
      peak: d.peak ? parseFloat(d.peak) : undefined,
      rocket: d.rocket === "true",
      moon: d.moon === "true",
      moonX: d.moonX ? parseFloat(d.moonX) : undefined,
      seed: d.seed ? parseFloat(d.seed) : 0
    };
  }

  var canvases = [];
  var hero = document.querySelector(".banner-canvas");
  // The hero follows the theme: dusk with a moon in dark, daytime sky in light.
  var heroOpts = { rocket: true, peak: 0.52 };
  function heroTheme() {
    var light = document.documentElement.dataset.theme === "light";
    heroOpts.preset = light ? "noon" : "dusk";
    heroOpts.moon = !light;
    heroOpts.sun = light;
  }
  heroTheme();
  if (hero) canvases.push([hero, heroOpts]);
  document.addEventListener("themechange", function () {
    var before = heroOpts.preset;
    heroTheme();
    if (hero && heroOpts.preset !== before) {
      hero.width = 0; // paint() skips same-size canvases; force a redraw
      paint(hero, heroOpts);
    }
  });
  document.querySelectorAll("canvas[data-scene]").forEach(function (c) { canvases.push([c, optsFrom(c)]); });

  function drawAll() {
    canvases.forEach(function (pair) { if (pair[0].offsetParent !== null) paint(pair[0], pair[1]); });
  }
  window.SahelionScenes = { redraw: drawAll };

  drawAll();
  if ("ResizeObserver" in window) {
    var ro = new ResizeObserver(drawAll);
    canvases.forEach(function (pair) { ro.observe(pair[0]); });
  } else {
    window.addEventListener("resize", drawAll);
  }
})();
