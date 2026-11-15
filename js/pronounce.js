// Name pronunciation. Plays assets/name-pronunciation.mp3 when that recording
// exists; otherwise falls back to the browser's speech synthesis.
(function () {
  var btn = document.querySelector(".say-name");
  if (!btn) return;
  var audio = null, checked = false;

  function playing(on) { btn.classList.toggle("is-playing", on); }

  function speak() {
    if (!("speechSynthesis" in window)) { playing(false); return; }
    var u = new SpeechSynthesisUtterance(btn.dataset.say);
    u.rate = 0.85;
    u.onend = u.onerror = function () { playing(false); };
    window.speechSynthesis.cancel();
    playing(true);
    window.speechSynthesis.speak(u);
  }

  btn.addEventListener("click", function () {
    var go = function () {
      if (!audio) { speak(); return; }
      audio.currentTime = 0;
      playing(true);
      audio.play().catch(function () { speak(); });
    };
    if (checked) { go(); return; }
    checked = true;
    fetch(btn.dataset.src, { method: "HEAD" })
      .then(function (r) {
        if (r.ok) {
          audio = new Audio(btn.dataset.src);
          audio.onended = audio.onerror = function () { playing(false); };
        }
      })
      .catch(function () {})
      .then(go);
  });

  // Hide the button if there is neither a recording nor speech synthesis.
  if (!("speechSynthesis" in window)) {
    fetch(btn.dataset.src, { method: "HEAD" })
      .then(function (r) { if (!r.ok) btn.hidden = true; })
      .catch(function () { btn.hidden = true; });
  }
})();
