// Runs first in <head>: blocks framing by other sites, then applies the saved light/dark choice
// before first paint (falling back to the system setting).
(function () {
  "use strict";
  // Clickjacking guard. GitHub Pages can't send X-Frame-Options or CSP frame-ancestors (and meta CSP
  // ignores frame-ancestors), so refuse to show the page inside another site's frame. Reading
  // top.location.origin throws when the top window is cross-origin; same-origin frames (our tests) pass.
  try {
    if (window.top !== window.self && window.top.location.origin !== window.location.origin) throw new Error("framed");
  } catch (e) {
    document.documentElement.style.display = "none";
    try { window.top.location.replace(window.location.href); } catch (e2) { /* browsers may block this; the page stays hidden */ }
    return;
  }
  var KEY = "fwmigration:theme";
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function saved() { try { var v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : ""; } catch (e) { return ""; } }
  function current() { return saved() || (mq && mq.matches ? "dark" : "light"); }
  function apply() {
    var t = current();
    document.documentElement.setAttribute("data-theme", t);
    var b = document.getElementById("theme-toggle");
    if (b) {
      var next = t === "dark" ? "light" : "dark";
      b.setAttribute("aria-label", "Switch to " + next + " mode");
      b.title = "Switch to " + next + " mode";
    }
  }
  apply();
  // Paper is always light.
  window.addEventListener("beforeprint", function () { document.documentElement.setAttribute("data-theme", "light"); });
  window.addEventListener("afterprint", apply);
  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (!saved()) apply(); });
  document.addEventListener("DOMContentLoaded", function () {
    apply();
    var b = document.getElementById("theme-toggle");
    if (b) b.addEventListener("click", function () {
      try { localStorage.setItem(KEY, current() === "dark" ? "light" : "dark"); } catch (e) {}
      apply();
    });
  });
})();
