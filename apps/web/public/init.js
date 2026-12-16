// Runs before the first paint so the page never flashes the wrong theme.
(() => {
  try {
    const theme = localStorage.getItem("marsh002_theme");
    const dark =
      theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.setAttribute("data-color", localStorage.getItem("marsh002_color") || "ipon");
    root.setAttribute(
      "data-follow-accent",
      localStorage.getItem("marsh002_follow_accent") === "false" ? "false" : "true",
    );
  } catch {
    // Storage can be unavailable (private mode). The app applies the theme itself then.
  }
})();
