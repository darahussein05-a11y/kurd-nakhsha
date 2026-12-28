window.iqLoaded = true;
// Independent road layers from an indexed, locally saved OSM extract.
const iqCanvas = document.createElement("canvas"),
  iqLayer = L.layerGroup(),
  iqTiles = new Map();
let iqFile,
  iqMeta,
  iqOffset,
  iqNames,
  iqSerial = 0,
  iqActive = false,
  iqPoints = [];
function iqDB(file) {
  return new Promise((ok, no) => {
    const r = indexedDB.open("rey-iraq", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const d = r.result,
        t = d.transaction(
          "files",
          file === undefined ? "readonly" : "readwrite",
        ),
        s = t.objectStore("files"),
        q =
          file === undefined
            ? s.get("pack")
            : file
              ? s.put(file, "pack")
              : s.delete("pack");
      t.oncomplete = () => {
        d.close();
        ok(q.result);
      };
      t.onabort = () => no(t.error);
    };
  });
}
async function unpack(blob) {
  return new Response(
    blob.stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
async function openIQ(file, save) {
  const head = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(
    0,
    true,
  );
  if (head > 5000000) throw Error();
  const meta = JSON.parse(await file.slice(4, 4 + head).text());
  if (meta.format !== "rey-iq-1" || !meta.tiles || meta.names > 10000000)
    throw Error();
  const names = await unpack(file.slice(4 + head, 4 + head + meta.names));
  if (!Array.isArray(names)) throw Error();
  if (save) await iqDB(file);
  iqOffset = 4 + head;
  iqMeta = meta;
  iqFile = file;
  iqNames = names;
  iqTiles.clear();
  $("iqInfo").textContent =
    "Iraq • OpenStreetMap • 27/12/2026 • " +
    Math.round(file.size / 1048576) +
    " MB";
  $("iqToggle").disabled = false;
}
async function iqTile(id) {
  if (iqTiles.has(id)) return iqTiles.get(id);
  const entry = iqMeta.tiles[id];
  if (!entry) return [];
  const [off, n] = entry,
    p = unpack(iqFile.slice(iqOffset + off, iqOffset + off + n));
  if (iqTiles.size > 32) iqTiles.delete(iqTiles.keys().next().value);
  iqTiles.set(id, p);
  return p;
}
function tileRange(bounds) {
  const ids = [];
  for (
    let x = Math.floor(bounds.getSouth() * 20);
    x <= Math.floor(bounds.getNorth() * 20);
    x++
  )
    for (
      let y = Math.floor(bounds.getWest() * 20);
      y <= Math.floor(bounds.getEast() * 20);
      y++
    )
      ids.push(x * 10000 + y);
  return ids;
}
async function paintIraq() {
  if (!iqActive) return;
  const seq = ++iqSerial,
    z = map.getZoom(),
    bounds = map.getBounds(),
    size = map.getSize();
  const canvas = iqCanvas;
  canvas.width = size.x * 2;
  canvas.height = size.y * 2;
  canvas.style.width = size.x + "px";
  canvas.style.height = size.y + "px";
  L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]));
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  ctx.fillStyle = "#edf0e8";
  ctx.fillRect(0, 0, size.x, size.y);
  const xy = (x, y) => map.latLngToContainerPoint([x / 1e5, y / 1e5]);
  const data = await Promise.all(
    (z < 12 ? [-1] : tileRange(bounds)).map(iqTile),
  );
  if (seq !== iqSerial) return;
  const pois = [];
  const bins = new Set();
  for (const rows of data)
    for (const row of rows) {
      const k = row[0];
      if (!k) {
        pois.push(row);
        continue;
      }
      if ((z < 9 && k > 1) || (z < 13 && k > 2) || (z < 15 && k === 4))
        continue;
      ctx.strokeStyle = ["", "#d99651", "#e7bb78", "#adbdbe", "#bac4ad"][k];
      ctx.lineWidth = Math.max(
        0.65,
        Math.min(7, (z - 8) * 0.56 - (k - 1) * 0.94),
      );
      ctx.beginPath();
      for (let i = 4; i < row.length; i += 3) {
        const p = xy(row[i], row[i + 1]);
        if (i === 4) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  iqPoints = pois;
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#16353b";
  const labels = [];
  for (const r of pois) {
    const title = iqNames[r[3]],
      kind = iqNames[r[4]];
    if (
      !title ||
      (z < 9 && kind !== "city") ||
      (z < 14 && !["city", "town", "village", "suburb"].includes(kind))
    )
      continue;
    const p = xy(r[1], r[2]),
      half = ctx.measureText(title).width / 2 + 7;
    if (
      p.x < half ||
      p.x > map.getSize().x - half ||
      p.y < 0 ||
      p.y > map.getSize().y ||
      labels.some(
        (o) => Math.abs(o.y - p.y) < 27 && Math.abs(p.x - o.x) < half + o.half,
      )
    )
      continue;
    labels.push({ x: p.x, y: p.y, half });
    ctx.strokeText(title, p.x, p.y);
    ctx.fillText(title, p.x, p.y);
  }
}
function toggleIQ(enabled) {
  if (enabled && (!iqFile || watch !== null)) return;
  if (enabled) {
    if (scene || loading3) hide3();
    if ($("localMode").checked) {
      $("localMode").checked = false;
      localChange();
    }
    iqActive = true;
    streets.remove();
    sat.remove();
    $("sat").disabled = true;
    $("view3").disabled = true;
    map.attributionControl.addAttribution(
      "© OpenStreetMap contributors · ODbL",
    );
    map.getPane("tilePane").append(iqCanvas);
    map.on("moveend resize", paintIraq);
    $("iqToggle").textContent = "گەڕانەوە بۆ ئۆنلاین";
    $("profile").value = "pedestrian";
    $("profile").disabled = true;
    reset();
    closeSheet();
    paintIraq();
    say("عێراق • ئۆفلاین • ڕێگای پیادەی ناوخۆیی");
  } else if (iqActive) {
    iqActive = false;
    iqSerial++;
    map.off("moveend resize", paintIraq);
    iqCanvas.remove();
    streets.addTo(map);
    $("view3").disabled = $("sat").disabled = $("profile").disabled = false;
    $("iqToggle").textContent = "نەخشەی عێراق بکەرەوە";
    say("ئۆنلاین");
  }
}
async function iqRoute(pts) {
  if (Math.max(...pts.map((p) => p.distanceTo(pts[0]))) > 5000) throw Error();
  const ids = tileRange(
    L.latLngBounds(pts).extend(pts[0].toBounds(1400)).pad(0.12),
  );
  if (ids.length > 12) throw Error();
  graph.clear();
  for (const id of ids)
    for (const r of await iqTile(id)) {
      if (!r[0] || !r[2]) continue;
      let prev;
      for (let i = 4; i < r.length; i += 3) {
        const n = r[i + 2];
        if (!graph.has(n))
          graph.set(n, {
            p: L.latLng(r[i] / 1e5, r[i + 1] / 1e5),
            edges: new Map(),
          });
        const v = graph.get(n);
        if (prev) {
          prev.edges.set(v, iqNames[r[1]]);
          v.edges.set(prev, iqNames[r[1]]);
        }
        prev = v;
      }
    }
  return offlineRoute(pts);
}
async function iqFind(q, near) {
  const rows = near
    ? iqPoints
    : [...(await iqTile(-1)), ...iqPoints].filter((r) => r[0] === 0);
  const candidates = rows
    .filter((r) =>
      near
        ? iqNames[r[4]] === q
        : [r[3], r[5], r[6]].some((n) =>
            iqNames[n]?.toLowerCase().includes(q.toLowerCase()),
          ),
    )
    .map((r) => ({
      name: iqNames[r[3]] || q,
      p: L.latLng(r[1] / 1e5, r[2] / 1e5),
    }));
  const c = map.getCenter();
  for (const r of candidates
    .sort((a, b) => a.p.distanceTo(c) - b.p.distanceTo(c))
    .slice(0, 15))
    result(r.name, r.p, near);
  $(near ? "nearMsg" : "msg").textContent = candidates.length + " • Iraq";
}
$("iqToggle").onclick = () => toggleIQ(!iqActive);
$("iqFile").onchange = async (e) => {
  try {
    await openIQ(e.target.files[0], true);
    toggleIQ(true);
  } catch {
    $("iqInfo").textContent = "فایلەکە نەکرایەوە. بۆشایی و جۆری فایل بپشکنە.";
  }
};
$("iqDelete").onclick = async () => {
  toggleIQ(false);
  await iqDB(null);
  iqFile = null;
  iqTiles.clear();
  $("iqInfo").textContent = "";
  $("iqToggle").disabled = true;
  $("iqFile").value = "";
};
async function loadIQ() {
  try {
    let file = await iqDB();
    if (!file && navigator.userAgent.includes("ReyMinAndroid")) {
      const r = await fetch("/Iraq-Roads.reymap");
      if (r.ok) file = await r.blob();
    }
    if (file) {
      await openIQ(file, false);
      if (!navigator.onLine && !$("localMode").checked) toggleIQ(true);
    }
  } catch {
    $("iqInfo").textContent = "فایلەکە بەردەست نییە.";
  }
}
loadIQ();
