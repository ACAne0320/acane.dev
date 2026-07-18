// Runs before stylesheets apply so the stored theme and locale are
// reflected in the very first paint (no dark flash for light users).
// Keep the storage keys and fallback logic in sync with src/App.jsx.
(function () {
  try {
    var theme = localStorage.getItem("portfolio-shell.theme");
    if (theme !== "light" && theme !== "dark") theme = "dark";
    document.documentElement.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#1e1e2e" : "#eff1f5");

    var locale = localStorage.getItem("portfolio-shell.locale");
    if (locale !== "en-US" && locale !== "zh-CN") {
      var language = (navigator.language || "en").toLowerCase();
      locale = language.indexOf("zh") === 0 ? "zh-CN" : "en-US";
    }
    document.documentElement.lang = locale;
  } catch (error) {
    // localStorage can be unavailable; the HTML defaults still apply.
  }
})();
