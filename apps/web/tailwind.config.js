import containerQueries from "@tailwindcss/container-queries";
import plugin from "tailwindcss/plugin";

// @tailwindcss/container-queries only ships min-width container variants
// (`@[Npx]:` / `@sm:` etc.) — there's no max-width equivalent in the
// package, unlike core Tailwind's `max-[Npx]:` for the viewport. This adds
// a matching `@max-[Npx]:` variant so "shrink below N" rules can also query
// a container instead of the viewport. Also mirrors the package's
// `modifier` support (`@max-[Npx]/name:`) so it can target a named
// `@container/name` ancestor instead of always binding to the nearest one —
// needed wherever a rule must track a container other than its closest
// parent (e.g. the app shell's width, from inside a nested content pane).
const containerMaxWidth = plugin(({ matchVariant }) => {
  matchVariant(
    "@max",
    (value, { modifier }) => `@container ${modifier ?? ""} (max-width: ${value})`,
    { values: {} },
  );
});

/** @type {import('tailwindcss').Config} */
export default {
  content: { relative: true, files: ["./index.html", "./src/**/*.{ts,tsx}"] },
  theme: {
    extend: {
      height: {
        screen: "100dvh",
        "screen-safe": "calc(100dvh - env(safe-area-inset-bottom))",
      },
      fontFamily: {
        tajawal: ["var(--font-tajawal)"],
      },
      animation: {
        "vision-image-in": "vision-image-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1) both",
      },
      keyframes: {
        "vision-image-in": {
          from: { opacity: "0", transform: "scale(0.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
      },
    },
  },
  plugins: [containerQueries, containerMaxWidth],
};
