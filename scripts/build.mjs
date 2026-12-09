import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
await build({
  absWorkingDir: root,
  entryPoints: ["src/main.jsx"],
  outfile: "assets/cadence.js",
  bundle: true,
  minify: true,
  legalComments: "eof",
  platform: "browser",
  format: "esm",
  target: ["es2022"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "info"
});
