const fs = require('node:fs');
fs.mkdirSync('dist', { recursive: true });
for (const path of ['sw.js','style.css','index.html','app.js','manifest.webmanifest','pin.svg','vendor']) {
  fs.cpSync(path, 'dist/' + path, { recursive: true });
}
