import { fileURLToPath } from "node:url";

export default {
  plugins: {
    tailwindcss: { config: fileURLToPath(new URL("./tailwind.config.js", import.meta.url)) },
    [fileURLToPath(new URL("./postcss-font-size-adjustment.cjs", import.meta.url))]: {},
    autoprefixer: {},
  },
};
