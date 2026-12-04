/* One local preference for every view, including existing Wrapped preferences. */
(() => {
  const key = "velox-wrapped-theme";
  const media = matchMedia("(prefers-color-scheme: dark)");
  const names = {system: "System", light: "Hell", dark: "Dunkel"};
  let preference = "system";
  function apply(value) {
    preference = Object.hasOwn(names, value) ? value : "system";
    const scheme = preference === "system" ? (media.matches ? "dark" : "light") : preference;
    document.documentElement.dataset.theme = scheme;
    document.querySelector('meta[name="theme-color"]').content = scheme === "dark" ? "#08131f" : "#f4f7f8";
    const select = document.getElementById("appTheme");
    if (select) {
      select.value = preference;
      document.getElementById("page-wrapped").dataset.theme = preference;
      document.getElementById("wr-theme").textContent = "Darstellung · " + names[preference];
    }
  }
  function change(value) {
    apply(value);
    try { localStorage.setItem(key, preference); } catch { /* Session preference remains active. */ }
  }
  try { apply(localStorage.getItem(key)); } catch { apply("system"); }
  media.addEventListener("change", () => apply(preference));
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener("DOMContentLoaded", () => {
    apply(preference);
    document.getElementById("appTheme").onchange = event => change(event.target.value);
    document.getElementById("wr-theme").onclick = () => change({system:"light", light:"dark", dark:"system"}[preference]);
  });
})();
