// Package only the already-built production snapshot for local file viewing.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { build } from "esbuild";
import { join } from "node:path";
const read = (path) => readFileSync(join("dist", path), "utf8");
const manifest = JSON.parse(read("data/manifest.json"));
if (!/^[a-f0-9]{32}$/.test(manifest.id)) throw Error("Invalid manifest");
const snapshot = JSON.parse(read("data/snapshots/" + manifest.id + ".json"));
if (
  snapshot.id !== manifest.id ||
  snapshot.repos.some((p) => !["manual", "directory"].includes(p.source))
)
  throw Error("Invalid production snapshot");
const files = readdirSync("dist/assets");
const script = files.find((x) => x.startsWith("index-") && x.endsWith(".js"));
const bundle = await build({
  entryPoints: ["dist/assets/" + script],
  bundle: true,
  write: false,
  format: "iife",
  minify: true,
});
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = read("assets/" + files.find((x) => x.endsWith(".css")));
const data = JSON.stringify(snapshot).replaceAll("<", "\\u003c");
mkdirSync("dist-local", { recursive: true });
writeFileSync(
  "dist-local/SWoC-Radar.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SWoC Radar · Local snapshot</title><style>${css}</style><div id="root"></div><script type="application/json" id="local-snapshot">${data}</script><script>${js}</script></html>`,
);
