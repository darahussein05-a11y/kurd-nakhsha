const fs = require("node:fs");
fs.mkdirSync("dist", { recursive: true });
for (const path of [
  "icon192.png",
  "icon512.png",
  "sw.js",
  "style.css",
  "index.html",
  "app.js",
  "driver.js",
  "family.js",
  "iraq.js",
  "languages.js",
  "manifest.webmanifest",
  "pin.svg",
  "vendor",
]) {
  fs.cpSync(path, "dist/" + path, { recursive: true });
}
for (const file of ["maplibre-gl.js", "maplibre-gl.css", "LICENSE.txt"]) {
  fs.copyFileSync(
    "node_modules/maplibre-gl/dist/" + file,
    "dist/vendor/" + (file === "LICENSE.txt" ? "maplibre-LICENSE.txt" : file),
  );
}
