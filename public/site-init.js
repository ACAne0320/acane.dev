// Runs before first paint: apply the stored theme and pick the UI locale.
// Keep keys in sync with src/site/prefs.js.
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem("acane.theme");
    if (theme === "light" || theme === "dark") root.dataset.theme = theme;
    var locale = localStorage.getItem("acane.locale");
    if (locale !== "zh-CN" && locale !== "en-US") {
      locale = (navigator.language || "").toLowerCase().indexOf("zh") === 0 ? "zh-CN" : "en-US";
    }
    root.lang = locale;
    var dark = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#1C1D21" : "#F7F7F6");
  } catch (error) {
    // Defaults from the HTML apply.
  }
  // Images fade in once loaded (CSS: .fx in site.css). Load events do not
  // bubble, so listen in the capture phase; this runs before <body> is
  // parsed, so no image can finish first. Without this script images
  // simply show as they arrive.
  var mark = function (event) {
    if (event.target.tagName === "IMG") event.target.setAttribute("data-loaded", "");
  };
  document.addEventListener("load", mark, true);
  document.addEventListener("error", mark, true);
  root.classList.add("fx");
})();
