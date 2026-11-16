// GitHub contribution graph, drawn from data/contributions.json (a snapshot
// made by scripts/fetch-contributions.mjs). Columns are weeks (Sun-Sat rows);
// cells sweep in when the card scrolls into view; hover shows the day's count.
(function () {
  var card = document.querySelector(".gh-card");
  if (!card) return;
  var grid = card.querySelector(".gh-grid");
  var months = card.querySelector(".gh-months");
  var scroller = card.querySelector(".gh-scroll");
  var tip = card.querySelector(".gh-tip");
  var totalEl = document.getElementById("gh-total");
  var summaryEl = document.getElementById("gh-summary");
  var updatedEl = card.querySelector(".gh-updated");
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function parse(d) { var p = d.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }

  fetch("data/contributions.json")
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(build)
    .catch(function () {
      totalEl.textContent = "Contribution data isn't available right now.";
      card.classList.add("is-empty");
    });

  function build(data) {
    var days = data.days;
    var first = parse(days[0].date);
    var lead = first.getUTCDay(); // empty slots before Jan 1 in week 0
    var weeks = Math.ceil((days.length + lead) / 7);
    var today = new Date().toISOString().slice(0, 10);
    card.style.setProperty("--weeks", weeks);

    totalEl.textContent = data.total.toLocaleString("en-US") + " contributions in " + data.year;

    var frag = document.createDocumentFragment();
    var monthTotals = new Array(12).fill(0);
    days.forEach(function (d, i) {
      var slot = i + lead, col = Math.floor(slot / 7), row = slot % 7;
      var el = document.createElement("span");
      el.className = "gh-cell";
      el.dataset.l = d.level;
      el.dataset.i = i;
      if (d.date > today) el.classList.add("is-future");
      el.style.gridColumn = col + 1;
      el.style.gridRow = row + 1;
      el.style.setProperty("--c", col);
      frag.appendChild(el);
      monthTotals[parse(d.date).getUTCMonth()] += d.count;
    });
    grid.appendChild(frag);

    // Month labels sit over the week that holds the 1st.
    var lastCol = -3;
    for (var m = 0; m < 12; m++) {
      var idx = days.findIndex(function (d) { return parse(d.date).getUTCMonth() === m; });
      if (idx < 0) continue;
      var col = Math.floor((idx + lead) / 7);
      if (col - lastCol < 3) continue;
      lastCol = col;
      var lab = document.createElement("span");
      lab.textContent = MONTHS[m];
      lab.style.gridColumn = col + 1 + " / span 3";
      months.appendChild(lab);
    }

    var best = monthTotals.indexOf(Math.max.apply(null, monthTotals));
    var active = days.filter(function (d) { return d.count > 0; }).length;
    summaryEl.textContent = "Active on " + active + " days. Busiest month: " + FULL[best] + " with " + monthTotals[best] + " contributions.";
    if (data.fetchedAt) {
      var f = new Date(data.fetchedAt);
      updatedEl.textContent = "Updated " + MONTHS[f.getMonth()] + " " + f.getDate() + ", " + f.getFullYear();
    }

    // Open on the most recent weeks when the graph has to scroll.
    var todayIdx = days.findIndex(function (d) { return d.date === today; });
    var focusCol = todayIdx >= 0 ? Math.floor((todayIdx + lead) / 7) : weeks - 1;
    requestAnimationFrame(function () {
      var cellW = grid.scrollWidth / weeks;
      scroller.scrollLeft = Math.max(0, (focusCol + 2) * cellW - scroller.clientWidth);
    });

    // Sweep in on first view.
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { card.classList.add("is-in"); io.disconnect(); }
      }, { threshold: 0.3 });
      io.observe(card);
    } else {
      card.classList.add("is-in");
    }

    // Tooltip
    function show(el) {
      var d = days[+el.dataset.i];
      var date = parse(d.date);
      var label = MONTHS[date.getUTCMonth()] + " " + date.getUTCDate();
      tip.textContent = d.date > today ? label + ", ahead"
        : (d.count ? d.count + (d.count === 1 ? " contribution" : " contributions") : "No contributions") + " on " + label;
      var c = card.getBoundingClientRect(), r = el.getBoundingClientRect();
      tip.style.left = r.left - c.left + r.width / 2 + "px";
      tip.style.top = r.top - c.top + "px";
      tip.classList.add("is-on");
    }
    grid.addEventListener("pointerover", function (e) {
      if (e.target.classList.contains("gh-cell")) show(e.target);
    });
    // Mouse: hide on leave. Touch fires pointerleave right after the tap, so
    // there the tip stays until the next tap elsewhere or a scroll.
    grid.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse") tip.classList.remove("is-on");
    });
    document.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" && !grid.contains(e.target)) tip.classList.remove("is-on");
    }, { passive: true });
    window.addEventListener("scroll", function () { tip.classList.remove("is-on"); }, { passive: true });
    scroller.addEventListener("scroll", function () { tip.classList.remove("is-on"); }, { passive: true });
  }
})();
