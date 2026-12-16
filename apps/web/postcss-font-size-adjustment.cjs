/**
 * Keep authored sizes intact unless a font scope opts into an adjustment.
 * Runs after Tailwind so arbitrary sizes and responsive utilities work too.
 */
module.exports = () => ({
  postcssPlugin: "marsh002-font-size-adjustment",
  OnceExit(root) {
    root.walkDecls("font-size", (declaration) => {
      const match = /^(\d*\.?\d+)(px|rem)$/.exec(declaration.value);
      if (!match) return;

      const pixels = Number(match[1]) * (match[2] === "rem" ? 16 : 1);
      if (pixels < 1 || pixels > 30) return;

      declaration.value = `calc(${declaration.value} + var(--font-size-offset, 0px))`;
    });
  },
});

module.exports.postcss = true;
