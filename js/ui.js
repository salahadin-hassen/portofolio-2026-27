// Small interface behaviours:
// - sticky header that gains a backdrop once the page scrolls
// - nav scrollspy with a sliding pill under the current section
// - copy-to-clipboard buttons with a status toast
// - parallax depth on project images (fine pointers only)
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Theme toggle -------------------------------------------------------- */
  // The inline script in <head> sets data-theme before paint; this wires the
  // button, saves an explicit choice, and follows the system until one is made.
  var root = document.documentElement;
  var toggle = document.querySelector(".theme-toggle");
  var metaTheme = document.querySelector('meta[name="theme-color"]');
  var sysLight = window.matchMedia("(prefers-color-scheme: light)");
  var fadeTimer;

  function applyTheme(t, animate) {
    if (animate && !reduce) {
      root.classList.add("theme-fade");
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(function () { root.classList.remove("theme-fade"); }, 400);
    }
    root.dataset.theme = t;
    if (metaTheme) metaTheme.content = t === "light" ? "#E6D6B8" : "#080D0B";
    if (toggle) toggle.setAttribute("aria-label", t === "light" ? "Use dark theme" : "Use light theme");
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: t } }));
  }

  function savedTheme() {
    try { return localStorage.getItem("theme"); } catch (e) { return null; }
  }

  applyTheme(root.dataset.theme === "light" ? "light" : "dark", false);

  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = root.dataset.theme === "light" ? "dark" : "light";
      try { localStorage.setItem("theme", next); } catch (e) {}
      applyTheme(next, true);
    });
  }

  var onSystem = function (e) {
    var s = savedTheme();
    if (s !== "light" && s !== "dark") applyTheme(e.matches ? "light" : "dark", true);
  };
  if (sysLight.addEventListener) sysLight.addEventListener("change", onSystem);
  else if (sysLight.addListener) sysLight.addListener(onSystem);

  /* Sticky header ------------------------------------------------------- */
  var header = document.querySelector(".site-header");
  function onScroll() {
    if (header) header.classList.toggle("is-stuck", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Scrollspy ----------------------------------------------------------- */
  var links = Array.prototype.slice.call(document.querySelectorAll(".nav-links a[data-spy]"));
  var pill = document.querySelector(".nav-pill");
  var current = null;

  function movePill(link) {
    if (!pill) return;
    var li = link && link.parentElement; // the <li> is the positioned box inside the list
    // No pill for a hidden link (small screens hide "Home"), or it shows as a sliver.
    if (!li || !li.offsetWidth) { pill.style.opacity = "0"; return; }
    pill.style.opacity = "1";
    pill.style.width = li.offsetWidth + "px";
    pill.style.transform = "translateX(" + li.offsetLeft + "px)";
  }

  function setCurrent(id) {
    if (id === current) return;
    current = id;
    var active = null;
    links.forEach(function (a) {
      var on = a.dataset.spy === id;
      if (on) { a.setAttribute("aria-current", "true"); active = a; }
      else a.removeAttribute("aria-current");
    });
    movePill(active);
  }

  var sections = links.map(function (a) { return document.getElementById(a.dataset.spy); }).filter(Boolean);
  function spy() {
    // The current section is the last one whose top has passed a line 35% down the viewport.
    // Nav order differs from page order, so pick the passed section nearest the line.
    var line = window.innerHeight * 0.35, id = "top", best = -Infinity;
    sections.forEach(function (s) {
      var top = s.getBoundingClientRect().top;
      if (top <= line && top > best) { best = top; id = s.id; }
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) id = "contact";
    setCurrent(id);
  }
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; spy(); });
  }, { passive: true });
  window.addEventListener("resize", function () {
    var a = links.filter(function (l) { return l.dataset.spy === current; })[0];
    movePill(a);
  });
  if (pill) pill.classList.add("no-anim");
  spy();
  requestAnimationFrame(function () { if (pill) pill.classList.remove("no-anim"); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      var a = links.filter(function (l) { return l.dataset.spy === current; })[0];
      movePill(a);
    });
  }

  /* Copy + toast -------------------------------------------------------- */
  var toast = document.querySelector(".toast");
  var toastTimer;
  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-on"); }, 1800);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      ok ? resolve() : reject();
    });
  }

  document.querySelectorAll(".copy-btn").forEach(function (btn) {
    var label = btn.querySelector("span");
    btn.addEventListener("click", function () {
      copyText(btn.dataset.copy).then(function () {
        btn.classList.add("is-done");
        if (label) label.textContent = "Copied";
        showToast("Email copied to clipboard");
        setTimeout(function () {
          btn.classList.remove("is-done");
          if (label) label.textContent = "Copy";
        }, 1800);
      }, function () {
        showToast("Couldn't copy. Select the address instead.");
      });
    });
  });

  /* Intro photo swap ---------------------------------------------------- */
  // Turns on only if the second photo actually loads.
  var avatar = document.querySelector(".avatar");
  var alt = avatar && avatar.querySelector(".avatar-alt");
  if (alt && alt.dataset.src) {
    var probe = new Image();
    probe.onload = function () {
      alt.src = alt.dataset.src;
      alt.hidden = false;
      avatar.classList.add("has-alt");
      avatar.tabIndex = 0;
      avatar.setAttribute("role", "button");
      avatar.setAttribute("aria-pressed", "false");
      avatar.setAttribute("aria-label", "Show another photo of Salahadin");
      function toggle() {
        var on = avatar.classList.toggle("is-swapped");
        avatar.setAttribute("aria-pressed", on ? "true" : "false");
      }
      // Hover handles mouse; tap and keyboard toggle.
      avatar.addEventListener("click", function (e) {
        if (e.pointerType === "mouse") return;
        toggle();
      });
      avatar.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
      });
    };
    probe.src = alt.dataset.src;
  }

  /* Project image parallax --------------------------------------------- */
  if (!reduce && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".pcard-media").forEach(function (m) {
      m.addEventListener("pointermove", function (e) {
        var r = m.getBoundingClientRect();
        m.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        m.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
      m.addEventListener("pointerleave", function () {
        m.style.setProperty("--px", "0");
        m.style.setProperty("--py", "0");
      });
    });
  }
})();
