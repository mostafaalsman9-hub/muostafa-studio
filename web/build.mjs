import * as esbuild from "esbuild";
import fs from "fs";
const out = process.argv[2] || "dist";
fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out, {recursive: true});
await esbuild.build({entryPoints: ["src/app.js"], bundle: true, splitting: true, format: "esm", outdir: out, minify: true, target: "chrome90", chunkNames: "c/[name]-[hash]", logLevel: "info"});
for (const f of ["index.html", "style.css"]) fs.copyFileSync("src/" + f, out + "/" + f);
