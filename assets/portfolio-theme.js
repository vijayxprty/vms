(function () {
  var theme = "dark";
  try {
    var saved = localStorage.getItem("vk-theme");
    if (saved === "light" || saved === "dark") {
      theme = saved;
    } else if (localStorage.getItem("vijay-theme") === "day") {
      theme = "light";
    }
  } catch (error) {
    // Keep the default when browser storage is unavailable.
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
