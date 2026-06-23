import * as esbuild from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "fs";

mkdirSync("dist", { recursive: true });

// Sandbox main thread bundle.
await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  outfile: "dist/main.js",
  target: "es2017",
});

// UI bundle -> inline into a single HTML file (Figma requires one HTML doc).
const ui = await esbuild.build({
  entryPoints: ["src/ui/ui.ts"],
  bundle: true,
  write: false,
  target: "es2017",
});
const js = ui.outputFiles[0].text;
const css = readFileSync("src/ui/styles.css", "utf8");
const html = readFileSync("src/ui/index.html", "utf8")
  .replace("<!--CSS-->", `<style>${css}</style>`)
  .replace("<!--SCRIPT-->", `<script>${js}</script>`);
writeFileSync("dist/ui.html", html);

console.log("Build complete: dist/main.js, dist/ui.html");
