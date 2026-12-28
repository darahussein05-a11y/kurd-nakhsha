const fs = require('node:fs');
fs.mkdirSync('dist', { recursive: true });
for (const path of ['icon192.png','icon512.png','sw.js','style.css','index.html','app.js','manifest.webmanifest','pin.svg','vendor']) {
  fs.cpSync(path, 'dist/' + path, { recursive: true });
}
