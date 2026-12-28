"use strict";
const $ = (id) => document.getElementById(id),
  say = (t) => ($("msg").textContent = t),
  profile = () => $("profile").value;
const map = L.map("map", { zoomControl: false }).setView([36.19, 44.01], 12);
L.control.zoom({ position: "bottomleft" }).addTo(map);
const streets = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · OSRM · Valhalla · Photon',
}).addTo(map);
const sat = L.tileLayer(
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg",
  {
    maxNativeZoom: 12,
    maxZoom: 19,
    attribution: "NASA GIBS • Landsat 2000 • © OpenStreetMap",
  },
);
let a,
  b,
  am,
  bm,
  line,
  watch = null,
  rev = 0,
  loc = 0,
  search = 0,
  miss = 0,
  last = 0,
  busy = false,
  action = "",
  routes = [],
  selected,
  stops = [],
  progress = 0,
  wake,
  alertTime = 0,
  spoken = "",
  notice = "",
  lastSpeed = 0;
const overlays = L.layerGroup().addTo(map),
  points = L.layerGroup().addTo(map),
  flags = L.layerGroup().addTo(map);
const read = (k, f) => {
  try {
    return JSON.parse(localStorage.getItem("rey-" + k)) ?? f;
  } catch {
    return f;
  }
};
function write(k, v) {
  try {
    localStorage.setItem("rey-" + k, JSON.stringify(v));
  } catch {
    say("پاشەکەوتکردن لەم وێبگەڕەدا بەردەست نییە.");
  }
}
let places = read("places", []),
  reports = read("reports", []),
  osm = [];
const pad = () => ({
  paddingTopLeft: [
    24,
    innerWidth <= 640 ? document.querySelector("main").offsetHeight + 25 : 32,
  ],
  paddingBottomRight: [innerWidth <= 640 ? 30 : 445, 95],
  maxZoom: 16,
  animate: false,
});
function show(p, z = 16) {
  map.fitBounds([p, p], { ...pad(), maxZoom: z });
  focus3(p, z);
}
function button(parent, name, fn) {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = name;
  el.onclick = fn;
  parent.append(el);
  return el;
}
function row(id) {
  let el = document.createElement("div");
  el.className = "row";
  $(id).append(el);
  return el;
}
function marker(p, name, color, group = map) {
  return L.marker(p, {
    title: name,
    icon: L.divIcon({
      className: "",
      iconSize: [32, 32],
      html:
        '<div class="marker" style="background:' +
        color +
        '">' +
        name +
        "</div>",
    }),
  }).addTo(group);
}
function origin(p) {
  a = p;
  positionText();
  compact();
  sync3();
  am?.remove();
  am = marker(p, "١", "#225eca");
}
function fold(v) {
  $("panel").hidden = v;
  $("fold").textContent = v ? (selected ? "وردەکاری" : "گەڕان") : "×";
  $("fold").setAttribute("aria-label", v ? "گەڕان و وردەکاریی ڕێگا" : "داخستن");
  compact();
  document.querySelector("main").scrollTop = 0;
  $("fold").setAttribute("aria-expanded", String(!v));
}
$("fold").onclick = () => fold(!$("panel").hidden);
function choose(t) {
  if (t) fold(true);
  action = t;
  for (const name of ["via", "start", "report"])
    $(name).classList.toggle("active", t === name);
}
function stop() {
  loc++;
  if (watch !== null) {
    saveParking();
    navigator.geolocation.clearWatch(watch);
  }
  watch = null;
  $("dashboard").hidden = true;
  if (typeof renderVehicle === "function") {
    renderVehicle();
    driveMinutes = 0;
  }
  wake?.release();
  wake = null;
  silence();
  $("drive").hidden = true;
  positionText();
  compact();
  sync3();
  miss = 0;
  $("watch").textContent = "دەستپێکردنی گەشت";
  $("end").hidden = true;
  $("guide").hidden = true;
  $("speed").textContent = "";
  spoken = "";
  fold(true);
}
function reset() {
  stop();
  rev++;
  busy = false;
  overlays.clearLayers();
  line = selected = null;
  $("suggestion").hidden = true;
  routes = [];
  $("trip").hidden = true;
  compact();
  sync3();
  choose("");
  search++;
  $("results").replaceChildren();
}
function target(p) {
  reset();
  b = p;
  positionText();
  compact();
  sync3();
  bm?.remove();
  bm = marker(p, "٢", "#bc4504");
  say(a ? "ئێستا ڕێگا بدۆزەوە." : "شوێنی خۆت یان خاڵی دەستپێک دیاری بکە.");
}
function renderStops() {
  points.clearLayers();
  sync3();
  $("stops").replaceChildren();
  stops.forEach((p, i) => {
    marker(p, String(i + 1), "#7848a9", points);
    button($("stops"), "وەستان " + (i + 1) + " ×", () => {
      reset();
      stops.splice(i, 1);
      renderStops();
    });
  });
}
function pick(p) {
  if (action === "report") {
    reports.push({
      lat: p.lat,
      lng: p.lng,
      name: $("kind").value,
      delay: Math.min(240, Math.max(0, Number($("delay").value))),
      time: Date.now(),
    });
    choose("");
    drawFlags();
    say("ڕاپۆرتەکە لەم ئامێرە پاشەکەوت کرا.");
    if (selected) rank();
    return;
  }
  if (watch !== null) return say("بۆ گۆڕینی مەبەست گەشت بوەستێنە.");
  if (action === "via") {
    reset();
    if (stops.length >= 5) return say("تا پێنج وەستان زیاد بکە.");
    stops.push(p);
    renderStops();
    say("وەستان زیاد کرا.");
  } else if (action === "start") {
    reset();
    manualStart = true;
    origin(p);
    say(b ? "ئێستا ڕێگا بدۆزەوە." : "مەبەست دیاری بکە.");
  } else target(p);
}
map.on("click", (e) => (measure ? measurePoint(e.latlng) : pick(e.latlng)));
for (const n of ["start", "via"])
  $(n).onclick = () => {
    if (watch !== null) return say("سەرەتا گەشت بوەستێنە.");
    choose(action === n ? "" : n);
    say(
      action ? "شوێنەکە لەسەر نەخشە هەڵبژێرە یان بگەڕێ." : "مەبەست دیاری بکە.",
    );
  };
$("clear").onclick = () => {
  reset();
  am?.remove();
  bm?.remove();
  a = b = null;
  manualStart = false;
  stopFix();
  fixLayer?.remove();
  fix = null;
  positionText();
  compact();
  sync3();
  stops = [];
  renderStops();
  $("q").value = "";
  say("مەبەست دیاری بکە.");
};
async function json(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(18000) });
  if (!r.ok) throw Error();
  return r.json();
}
function parsePoint(q) {
  const arr = q.trim().split(/[,،\s]+/);
  if (
    arr.length === 2 &&
    arr.every((s) => /^-?\d+(\.\d+)?$/.test(s)) &&
    Math.abs(+arr[0]) <= 90 &&
    Math.abs(+arr[1]) <= 180
  )
    return L.latLng(+arr[0], +arr[1]);
}
document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  const q = $("q").value.trim();
  if (!q) return;
  const id = ++search,
    box = $("results");
  box.replaceChildren();
  const direct = parsePoint(q);
  if (direct) {
    pick(direct);
    show(direct);
    return;
  }
  if (voiceAction(q)) return;
  if (iqActive) return iqFind(q, false);
  if ($("localMode").checked || !navigator.onLine) return localList(q, false);
  say("دەگەڕێم…");
  try {
    const center = centerPoint(),
      data = await json(
        "https://photon.komoot.io/api/?limit=7&lat=" +
          center.lat.toFixed(2) +
          "&lon=" +
          center.lng.toFixed(2) +
          "&q=" +
          encodeURIComponent(q),
      );
    if (id !== search) return;
    for (const f of data.features) {
      const p = f.properties;
      button(
        box,
        [...new Set([p.name, p.city, p.state, p.country].filter(Boolean))].join(
          "، ",
        ) || q,
        () => {
          const [x, y] = f.geometry.coordinates;
          const pt = L.latLng(y, x);
          pick(pt);
          show(pt);
          box.replaceChildren();
        },
      );
    }
    say(
      box.children.length
        ? "شوێنەکە هەڵبژێرە."
        : "شوێن نەدۆزرایەوە. لەسەر نەخشە دیاری بکە.",
    );
  } catch {
    if (id === search) say("گەڕان بەردەست نییە. لەسەر نەخشە دیاری بکە.");
  }
};
$("mic").onclick = () => {
  try {
    if (navigator.userAgent.includes("ReyMinAndroid")) {
      location.href =
        "reymin://voice/" +
        ({ ar: "ar-IQ", en: "en-US" }[read("v5-lang", "ckb")] || "ckb-IQ");
      return;
    }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition,
      r = new R();
    r.lang = { ar: "ar-IQ", en: "en-US" }[read("v5-lang", "ckb")] || "ckb-IQ";
    r.onresult = (e) => {
      $("q").value = e.results[0][0].transcript;
      document.querySelector("form").requestSubmit();
    };
    r.onerror = () => say("دەنگ نەناسرا. ناوەکە بنووسە.");
    r.start();
    say("گوێ دەگرم…");
  } catch {
    say("گەڕانی دەنگی لەم وێبگەڕەدا نییە.");
  }
};
function turn(m) {
  if (m.type === "arrive") return "گەیشتن";
  if (m.type === "depart") return "دەستپێکردن";
  if (m.type.includes("roundabout") || m.type === "rotary")
    return "بازنە" + (m.exit ? " • دەرچوونی " + m.exit : "");
  return (
    {
      "slight right": "کەمێک بۆ ڕاست",
      "slight left": "کەمێک بۆ چەپ",
      right: "بۆ ڕاست",
      left: "بۆ چەپ",
      "sharp right": "بە توندی بۆ ڕاست",
      "sharp left": "بە توندی بۆ چەپ",
      uturn: "بگەڕێوە",
    }[m.modifier] || "ڕاستەوخۆ"
  );
}
function decode(s) {
  let i = 0,
    x = 0,
    y = 0,
    out = [];
  function num() {
    let k = 0,
      v = 0,
      c;
    do {
      if (i >= s.length || k > 30) throw Error();
      c = s.charCodeAt(i++) - 63;
      v |= (c & 31) << k;
      k += 5;
    } while (c >= 32);
    return v & 1 ? ~(v >> 1) : v >> 1;
  }
  while (i < s.length) {
    x += num();
    y += num();
    out.push(L.latLng(x / 1e6, y / 1e6));
  }
  return out;
}
async function valhalla(pts, mode) {
  const opts = {
    locations: pts.map((p) => ({ lat: p.lat, lon: p.lng })),
    costing: mode,
    costing_options: costing(mode),
    units: "kilometers",
    alternates: pts.length === 2 ? 2 : 0,
  };
  const d = await json(
    "https://valhalla1.openstreetmap.de/route?json=" +
      encodeURIComponent(JSON.stringify(opts)),
    { "X-Client-Id": location.hostname },
  );
  return [d, ...(d.alternates || [])]
    .filter((x) => x.trip)
    .map(({ trip }) => {
      const path = [],
        steps = [];
      for (const leg of trip.legs) {
        const offset = path.length;
        path.push(...decode(leg.shape));
        for (const m of leg.maneuvers) {
          let t = m.type;
          const label =
            t <= 3
              ? "دەستپێکردن"
              : t <= 6
                ? "گەیشتن"
                : [12, 13].includes(t)
                  ? "بگەڕێوە"
                  : [9, 10, 11, 18, 20, 23, 35, 37].includes(t)
                    ? "بۆ ڕاست"
                    : [14, 15, 16, 19, 21, 24, 36, 38].includes(t)
                      ? "بۆ چەپ"
                      : t === 26
                        ? "بازنە"
                        : t === 27
                          ? "دەرچوون لە بازنە"
                          : "ڕاستەوخۆ";
          steps.push({
            index: offset + m.begin_shape_index,
            street: m.street_names?.[0] || "",
            label: label + " " + (m.street_names?.[0] || ""),
          });
        }
      }
      return {
        path,
        steps,
        distance: trip.summary.length * 1000,
        duration: trip.summary.time,
      };
    });
}
async function requestRoutes(pts, mode) {
  if (iqActive) return iqRoute(pts);
  if ($("localMode").checked) return offlineRoute(pts);
  if (
    mode !== "auto" ||
    ["avoidFree", "avoidToll", "avoidFerry"].some((id) => $(id).checked)
  )
    return valhalla(pts, mode);
  try {
    const d = await json(
      "https://router.project-osrm.org/route/v1/driving/" +
        pts.map((p) => p.lng + "," + p.lat).join(";") +
        "?overview=full&alternatives=" +
        (pts.length === 2) +
        "&geometries=geojson&steps=true",
    );
    if (!d.routes?.length || d.waypoints.some((w) => w.distance > 300))
      throw Error();
    return d.routes.map((r) => {
      const path = r.geometry.coordinates.map(([x, y]) => L.latLng(y, x));
      let index = 0;
      const steps = r.legs
        .flatMap((l) => l.steps)
        .map((s) => {
          const [x, y] = s.maneuver.location,
            p = L.latLng(y, x);
          let k = index;
          while (k < path.length - 1 && p.distanceTo(path[k]) > 1) k++;
          if (p.distanceTo(path[k]) < 5) index = k;
          return {
            index,
            street: s.name || "",
            label: turn(s.maneuver) + " " + s.name,
          };
        });
      return { path, steps, distance: r.distance, duration: r.duration };
    });
  } catch {
    return valhalla(pts, "auto");
  }
}
function nearest(p, r, from = 0) {
  const v = map.project(p, 17);
  let best = Infinity,
    index = 0;
  for (let i = Math.max(1, from); i < r.xy.length; i++) {
    const m = L.LineUtil.pointToSegmentDistance(v, r.xy[i - 1], r.xy[i]);
    if (m < best) {
      best = m;
      index = i;
    }
  }
  return {
    index,
    m: (best * 156543.034 * Math.cos((p.lat * Math.PI) / 180)) / 131072,
  };
}
function prepare(r) {
  r.xy = r.path.map((p) => map.project(p, 17));
  r.dist = [0];
  for (let i = 1; i < r.path.length; i++)
    r.dist.push(r.dist[i - 1] + r.path[i].distanceTo(r.path[i - 1]));
  prepareBends(r);
  return r;
}
function rank() {
  for (const r of routes) {
    const nearby = reports.filter(
      (f) => Date.now() - f.time < 86400000 && nearest(L.latLng(f), r).m < 32,
    );
    r.blocked = nearby.some((f) => f.name === "ڕێگای داخراو");
    r.community = delayInfo(r);
    r.time =
      r.duration + r.community + nearby.reduce((x, f) => x + 60 * f.delay, 0);
  }
  const mode = $("mode").value,
    min = Math.min(...routes.filter((r) => !r.blocked).map((r) => r.time));
  const score = (r) =>
    mode === "smart"
      ? r.time <= min * 1.15
        ? r.distance
        : 1e9 + r.time
      : mode === "duration"
        ? r.time
        : r[mode];
  routes.sort(
    (x, y) => Number(x.blocked) - Number(y.blocked) || score(x) - score(y),
  );
  selectRoute(routes[0]);
}
function distance(n) {
  return n >= 1000 ? (n / 1000).toFixed(1) + " کم" : Math.round(n) + " مەتر";
}
function selectRoute(r) {
  fuel(r);
  $("suggestion").hidden = true;
  if (r.blocked && watch !== null) stop();
  selected = r;
  overlays.clearLayers();
  progress = 0;
  spoken = "";
  $("choices").replaceChildren();
  $("steps").replaceChildren();
  $("trip").hidden = false;
  for (const other of routes) {
    if (other !== r)
      L.polyline(other.path, {
        color: "#687584",
        weight: 5,
        opacity: 0.74,
        interactive: false,
      }).addTo(overlays);
    const el = button(
      $("choices"),
      distance(other.distance) +
        " • " +
        Math.ceil(other.time / 60) +
        " خولەک" +
        (other.blocked ? " ⚠" : ""),
      () => selectRoute(other),
    );
    el.classList.toggle("active", r === other);
  }
  line = L.polyline(r.path, {
    color: r.blocked ? "#b93b2b" : "#006da8",
    weight: 6,
    interactive: false,
  }).addTo(overlays);
  $("summary").textContent = r.blocked
    ? "⚠ ڕاپۆرتی داخستنی ڕێگا هەیە"
    : "گەیشتن نزیکەی " +
      new Date(Date.now() + r.time * 1000).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      });
  $("watch").disabled = r.blocked && watch === null;
  if (watch === null) {
    $("panel").prepend($("trip"));
    fold(true);
    document.querySelector("main").scrollTop = 0;
  }
  for (const s of r.steps) {
    let li = document.createElement("li");
    li.textContent = s.label;
    $("steps").append(li);
  }
  say(r.blocked ? "ڕێگایەکی تر هەڵبژێرە." : "ڕێگا ئامادەیە.");
  sync3();
  compact();
  if (watch === null) {
    map.fitBounds(line.getBounds().extend(a).extend(b), pad());
    fitScene();
  }
}
async function route() {
  if (!b) return say("سەرەتا مەبەست دیاری بکە.");
  if (!a) return gps(true);
  const id = ++rev;
  busy = true;
  compact();
  last = Date.now();
  miss = 0;
  choose("");
  say("ڕێگا دەدۆزمەوە…");
  try {
    const list = await requestRoutes([a, ...stops, b], profile());
    if (id !== rev) return;
    const valid = list
      .filter(
        (r) =>
          r.path.length > 1 &&
          r.path[0].distanceTo(a) < 350 &&
          r.path.at(-1).distanceTo(b) < 350,
      )
      .slice(0, 3)
      .map(prepare);
    if (!valid.length) throw Error();
    routes = valid;
    rank();
    if (watch !== null) announce("ڕێگای نوێ", "reroute" + rev);
  } catch {
    if (id === rev)
      say(
        line
          ? "نوێکردنەوە نەکرا. ڕێگای پێشوو ماوەتەوە."
          : "ڕێگا نەدۆزرایەوە. خاڵەکان یان ئینتەرنێت بپشکنە.",
      );
  } finally {
    if (id === rev) busy = false;
    compact();
  }
}
function announce(t, key) {
  $("guide").hidden = false;
  $("guide").textContent = t;
  if (key === spoken) return;
  spoken = key;
  if ($("access").checked) navigator.vibrate?.(150);
  if ($("voice").checked) speak(t);
}
async function keep() {
  try {
    const l = await navigator.wakeLock.request("screen");
    if (watch === null) l.release();
    else wake = l;
  } catch {}
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && watch !== null) keep();
});
function navigate(c) {
  const r = selected;
  if (!r || busy) return;
  const speed = c.speed == null ? null : Math.round(c.speed * 3.6);
  $("speed").textContent = speed == null ? "" : speed + " km/h";
  driveFollow(speed);
  const close = profile() === "pedestrian" ? 18 : 45;
  if (stops.length && a.distanceTo(stops[0]) < close) {
    stops.shift();
    renderStops();
  }
  if (!stops.length && a.distanceTo(b) < close && c.accuracy < 30) {
    stop();
    say("نزیکی مەبەستیت.");
    announce("نزیکی مەبەستیت", "arrival");
    return;
  }
  const hit = nearest(a, r, Math.max(0, progress - 10));
  miss =
    hit.m > Math.max(profile() === "pedestrian" ? 30 : 65, 2 * c.accuracy)
      ? miss + 1
      : 0;
  if (miss) {
    $("guide").hidden = true;
    if (miss >= 2 && Date.now() - last > 15000) route();
    else say("پشکنینی دووری لە ڕێگا…");
    return;
  }
  progress = hit.index;
  const pos = r.dist[progress] - a.distanceTo(r.path[progress]);
  const remaining = Math.max(0, r.dist.at(-1) - pos);
  $("stats").textContent =
    distance(remaining) +
    " • " +
    Math.ceil((r.time * remaining) / Math.max(1, r.dist.at(-1)) / 60) +
    " خولەک";
  const next = r.steps.find((s) => s.index > 0 && r.dist[s.index] > pos + 10);
  const estimated =
    profile() === "auto" && c.accuracy < 18 ? speedAt(a, r, progress) : 0;
  const limit = +$("limit").value || estimated;
  driverPanel(r, pos, remaining, next, speed, limit);
  if (estimated && !+$("limit").value)
    $("speed").textContent += " • ~" + estimated;
  if (
    speed !== null &&
    limit > 0 &&
    speed > limit &&
    (!next || r.dist[next.index] - pos > 100)
  ) {
    $("speed").style.color = "#ffbe95";
    announce("خێرایی لە سنووری دیاریکراو زیاترە", "speed");
    return;
  }
  $("speed").style.color = "";
  for (const f of [...reports, ...osm]) {
    if (f.time && Date.now() - f.time > 86400000) continue;
    const point = L.latLng(f);
    if (a.distanceTo(point) > 510) continue;
    const n = nearest(point, r);
    const d = r.dist[n.index] - point.distanceTo(r.path[n.index]) - pos;
    if (n.m < 22 && d > 10 && d <= 500) {
      const key = f.lat + ":" + f.lng + ":" + (d <= 200 ? 2 : 1);
      if (!r.warn) r.warn = new Set();
      if (!r.warn.has(key)) {
        r.warn.add(key);
        alertTime = Date.now();
        announce(f.name + " • " + distance(d), key);
        return;
      }
    }
  }
  if (Date.now() - alertTime < 4000) return;
  if (next) {
    const d = r.dist[next.index] - pos;
    announce(
      distance(d) + " • " + next.label,
      next.index + ":" + (d < 60 ? 0 : d < 200 ? 1 : d < 500 ? 2 : 3),
    );
  }
  say(
    distance(Math.max(0, r.dist.at(-1) - pos)) +
      " ماوە • وردی " +
      Math.round(c.accuracy) +
      " مەتر",
  );
}
function gps(run = false, track = false, resume = false) {
  if (!navigator.geolocation) return say("شوێن بە دەستی دیاری بکە.");
  stopFix();
  stop();
  rev++;
  busy = false;
  const token = loc;
  say("چاوەڕێی شوێنی ورد…");
  function ok(pos) {
    if (token !== loc) return;
    const c = pos.coords;
    if (
      c.accuracy > (profile() === "pedestrian" ? 30 : 60) ||
      Date.now() - pos.timestamp > 20000
    ) {
      miss = 0;
      $("guide").hidden = true;
      return say(
        "وردی شوێن بەس نییە. دووبارە هەوڵ بدە یان بە دەستی دیاری بکە.",
      );
    }
    const p = L.latLng(c.latitude, c.longitude);
    if (!checkPoint(p, c, pos.timestamp)) return;
    updateFix(p);
    if (!track) {
      manualStart = false;
      if (!run) reset();
      origin(p);
      if (run)
        route().then(() => {
          if (
            resume &&
            token === loc &&
            selected &&
            !selected.blocked &&
            !busy &&
            $("msg").textContent.indexOf("نەکرا") < 0
          )
            gps(false, true);
        });
      else {
        say("وردی شوێن نزیکەی " + Math.round(c.accuracy) + " مەترە.");
        show(a);
      }
      return;
    }
    manualStart = false;
    origin(p);
    navigate(c);
  }
  function fail() {
    if (token === loc) {
      fix = null;
      fixLayer?.remove();
      sync3();
      stop();
      say("شوێن وەرنەگیرا. مۆڵەتی Location بپشکنە یان بە دەستی دیاری بکە.");
    }
  }
  const opts = { enableHighAccuracy: true, maximumAge: 0, timeout: 18000 };
  if (track) {
    $("watch").textContent = "وەستاندنی گەشت";
    watch = navigator.geolocation.watchPosition(ok, fail, opts);
    keep();
    fold(true);
    $("drive").hidden = false;
    positionText();
    $("stats").textContent = "چاوەڕێی GPS…";
    $("end").hidden = false;
  } else navigator.geolocation.getCurrentPosition(ok, fail, opts);
}
$("gps").onclick = () => gps();
$("go").onclick = () => {
  stop();
  route();
};
$("lost").onclick = () => gps(true);
$("mode").onchange = () => {
  if (routes.length) rank();
};
$("profile").onchange = () => {
  reset();
  if (a && b) route();
};
$("watch").onclick = () => {
  if (watch === null && !selected?.blocked) {
    remember();
    gps(false, true);
  } else {
    stop();
    rev++;
    busy = false;
    say("گەشت وەستا.");
  }
};
for (const el of document.querySelectorAll(".close"))
  el.onclick = () => el.closest("dialog").close();
for (const k of ["dark", "voice", "access", "follow", "limit"]) {
  let el = $(k),
    prop = k === "limit" ? "value" : "checked";
  el[prop] = read(k, el[prop]);
  function apply() {
    document.body.classList.toggle(k, !!el[prop]);
    write(k, el[prop]);
  }
  apply();
  el.onchange = () => {
    apply();
    if (
      k === "voice" &&
      el.checked &&
      !phrases.some((p) => read("audio-" + p, null))
    ) {
      if (
        !window.speechSynthesis ||
        !speechSynthesis.getVoices().some((v) => /^(ku|ckb)/.test(v.lang))
      )
        alert("دەنگی کوردی لە ئامێرەکەت نەدۆزرایەوە. لەوانەیە دەنگ کار نەکات.");
    }
  };
}
function listPlaces() {
  $("places").replaceChildren();
  places.forEach((f, i) => {
    const el = row("places");
    button(el, f.name, () => {
      $("sheet").close();
      const p = L.latLng(f);
      pick(p);
      show(p);
    });
    button(el, "سڕینەوە", () => {
      places.splice(i, 1);
      write("places", places);
      listPlaces();
    });
  });
}
$("tools").onclick = () => {
  listPlaces();
  $("sheet").showModal();
};
$("save").onclick = () => {
  if (!b) return alert("سەرەتا مەبەست دیاری بکە.");
  const name = prompt("ناوی شوێن", $("q").value);
  if (name?.trim()) {
    places.unshift({ name: name.trim().slice(0, 70), lat: b.lat, lng: b.lng });
    write("places", places);
    listPlaces();
  }
};
$("share").onclick = async () => {
  if (!b) return alert("سەرەتا مەبەست دیاری بکە.");
  const url =
    location.origin +
    location.pathname +
    "?at=" +
    b.lat.toFixed(6) +
    "," +
    b.lng.toFixed(6);
  try {
    if (navigator.share) await navigator.share({ title: "ڕێی من", url });
    else prompt("لینکی شوێن", url);
  } catch {}
};
function drawFlags() {
  flags.clearLayers();
  reports = reports.filter((f) => Date.now() - f.time < 86400000);
  write("reports", reports);
  for (const f of [...reports, ...osm])
    L.circleMarker(L.latLng(f), {
      radius: 8,
      color: "white",
      weight: 2,
      fillColor: f.time ? "#c13730" : "#754eb5",
      fillOpacity: 1,
    })
      .bindTooltip(f.name + (f.delay ? " • " + f.delay + " خولەک" : ""))
      .addTo(flags);
}
function listReports() {
  $("items").replaceChildren();
  reports.forEach((f, i) => {
    const el = row("items");
    button(el, f.name + " • " + f.delay + " خولەک", () => {
      $("reports").close();
      show(L.latLng(f));
    });
    button(el, "لینک", () => shareFlag(f));
    if (f.name !== "بازگە") button(el, "بڵاوکردنەوە", () => publishFlag(f));
    button(el, "سڕینەوە", () => {
      reports.splice(i, 1);
      drawFlags();
      listReports();
      if (selected) rank();
    });
  });
}
drawFlags();
$("report").onclick = () => {
  drawFlags();
  listReports();
  $("reports").showModal();
};
$("placeReport").onclick = () => {
  $("reports").close();
  choose("report");
  say("شوێنی ڕاپۆرت لەسەر نەخشە دیاری بکە.");
};
let lastScan = 0;
let roads = [];
function speedAt(p, route, index) {
  const next = route.path[index],
    prev = route.path[index - 1];
  if (!prev || !next) return 0;
  const delta = map.project(next, 17).subtract(map.project(prev, 17));
  const v = map.project(p, 17),
    matches = new Set();
  for (const road of roads) {
    for (let i = 1; i < road.path.length; i++) {
      const x = road.path[i - 1],
        y = road.path[i],
        d = y.subtract(x);
      if (
        Math.abs(d.x * delta.x + d.y * delta.y) <
        0.94 * Math.hypot(d.x, d.y) * Math.hypot(delta.x, delta.y)
      )
        continue;
      if (L.LineUtil.pointToSegmentDistance(v, x, y) < 11)
        matches.add(road.limit);
    }
  }
  return matches.size === 1 ? [...matches][0] : 0;
}

$("hazards").onclick = async () => {
  $("sheet").close();
  if (Date.now() - lastScan < 30000)
    return say("پاش ٣٠ چرکە دووبارە تاقی بکەوە.");
  lastScan = Date.now();
  const p = centerPoint(),
    around = "(around:4000," + p.lat.toFixed(4) + "," + p.lng.toFixed(4) + ")";
  say("پشکنینی دەوروبەری ناوەندی نەخشە…");
  try {
    const d = await json(
      "https://overpass-api.de/api/interpreter?data=" +
        encodeURIComponent(
          "[out:json][timeout:12];(node[highway=speed_camera]" +
            around +
            ";node[traffic_calming]" +
            around +
            ";);out 300;way[highway][maxspeed](around:1200," +
            p.lat.toFixed(4) +
            "," +
            p.lng.toFixed(4) +
            ");out body 250 geom;",
        ),
    );
    roads = d.elements
      .filter(
        (f) => f.type === "way" && f.geometry && /^\d+$/.test(f.tags.maxspeed),
      )
      .map((f) => ({
        limit: +f.tags.maxspeed,
        path: f.geometry
          .filter(Boolean)
          .map((pt) => map.project(L.latLng(pt.lat, pt.lon), 17)),
      }));
    osm = d.elements
      .filter((f) => f.type === "node")
      .map((f) => ({
        lat: f.lat,
        lng: f.lon,
        name: f.tags.highway === "speed_camera" ? "کامێرا" : "هێواشکەرەوە",
      }));
    drawFlags();
    say(osm.length + " خاڵی OSM لە ٤ کم • زانیارییەکان لەوانەیە ناتەواو بن.");
  } catch {
    say("پشکنین سەرکەوتوو نەبوو. دواتر تاقی بکەوە.");
  }
};
$("sat").onclick = () => {
  if (scene || loading3) hide3();
  const on = map.hasLayer(streets);
  map.removeLayer(on ? streets : sat);
  (on ? sat : streets).addTo(map);
  $("sat").textContent = on ? "شەقام" : "ئاسمانی";
  if (on) {
    if (map.getZoom() > 12) map.setZoom(12);
    say("وێنەی ئەرشیفی Landsat • ساڵی ٢٠٠٠");
  } else say("نەخشەی شەقام");
};
let scene = null,
  loading3 = false,
  ready3 = false,
  markers3 = [],
  timer3;
let fix = null,
  fixLayer = null,
  fixWatch = null,
  manualStart = false;
const ll = (p) => [p.lng, p.lat];
function centerPoint() {
  if (!ready3) return map.getCenter();
  const p = scene.getCenter();
  return L.latLng(p.lat, p.lng);
}
function mapInsets() {
  const top = Math.ceil(
    document.querySelector("main").getBoundingClientRect().bottom,
  );
  return innerWidth <= 640
    ? {
        top: Math.min(top + 26, innerHeight * 0.55),
        bottom: 120,
        right: 48,
        left: 48,
      }
    : {
        top: 60,
        bottom: 120,
        right: Math.min(462, innerWidth * 0.57),
        left: 54,
      };
}
function fitScene(overview = false) {
  if (!ready3) return;
  const pts = [a, b, ...stops, ...(selected?.path || [])].filter(Boolean);
  if (watch !== null && fix && !overview) {
    focus3(fix);
    return;
  }
  if (pts.length > 1) {
    scene.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    const bounds = new maplibregl.LngLatBounds();
    for (const p of pts) bounds.extend(ll(p));
    scene.fitBounds(bounds, {
      duration: 0,
      maxZoom: 16,
      padding: mapInsets(),
      pitch: 38,
      bearing: 0,
    });
  } else if (pts.length) focus3(pts[0]);
  else if (fix) focus3(fix);
}
function focus3(p, z = 16) {
  if (!ready3) return;
  scene.jumpTo({
    center: ll(p),
    zoom: Math.max(1, z - 0.5),
    pitch: 50,
    bearing: scene.getBearing(),
    padding: mapInsets(),
  });
}
function lineData(pts) {
  return {
    type: "FeatureCollection",
    features:
      pts?.length > 1
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: pts.map(ll) },
            },
          ]
        : [],
  };
}
function paint3() {
  if (!ready3) return;
  for (const m of markers3) m.remove();
  markers3 = [];
  function pin(p, kind, label, title) {
    if (!p) return;
    const el = document.createElement("div");
    el.className = "pin3 " + kind;
    el.textContent = label;
    if (kind === "car3") el.innerHTML = carIcon(heading - scene.getBearing());
    el.title = title;
    el.setAttribute("aria-label", title);
    markers3.push(
      new maplibregl.Marker({
        element: el,
        anchor: "center",
        opacityWhenCovered: "1",
      })
        .setLngLat(ll(p))
        .addTo(scene),
    );
  }
  scene.getSource("trip").setData(lineData(selected?.path));
  scene.getSource("tape").setData(lineData(measure));
  scene.setPaintProperty(
    "trip-line",
    "line-color",
    selected?.blocked ? "#cf4334" : "#0075bf",
  );
  if (a && (!fix || a.distanceTo(fix) > 14)) pin(a, "start3", "١", "دەستپێک");
  stops.forEach((p, i) => pin(p, "via3", String(i + 1), "وەستان"));
  pin(b, "end3", "٢", "مەبەست");
  pin(fix, isDriving() ? "car3" : "gps3", "", "شوێنی من");
  if (typeof viewer !== "undefined" && viewer)
    pin(viewer.getLatLng(), "via3", "♥", "خێزان");
  const hazards = [];
  for (const group of [flags, crowd])
    group.eachLayer((m) =>
      hazards.push({
        type: "Feature",
        properties: { color: m.options.fillColor },
        geometry: { type: "Point", coordinates: ll(m.getLatLng()) },
      }),
    );
  scene
    .getSource("alerts")
    .setData({ type: "FeatureCollection", features: hazards });
}
let queued = false;
function sync3() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      paint3();
    });
  }
}
function updateFix(p) {
  fix = p;
  fixLayer?.remove();
  fixLayer = L.circleMarker(p, {
    radius: 9,
    weight: 3,
    color: "white",
    fillColor: "#0976fc",
    fillOpacity: 1,
    interactive: false,
  }).addTo(map);
  renderVehicle();
  sync3();
}
function stopFix() {
  if (fixWatch !== null) navigator.geolocation.clearWatch(fixWatch);
  fixWatch = null;
}
function locateHere(center = true) {
  if (!navigator.geolocation) return say("Location بەردەست نییە.");
  if (watch !== null) {
    if (fix) show(fix);
    else say("چاوەڕێی GPS…");
    return;
  }
  stopFix();
  let first = true;
  const ok = (pos) => {
    const c = pos.coords;
    if (c.accuracy > 60 || Date.now() - pos.timestamp > 20000) {
      if (first) say("شوێنەکە ناوردە. Precise Location چالاک بکە.");
      return;
    }
    const p = L.latLng(c.latitude, c.longitude);
    updateFix(p);
    if (!manualStart && !selected && !busy && watch === null) origin(p);
    if (first && !selected && b && !manualStart && ready3) fitScene();
    if (first) {
      first = false;
      if (center || (!b && !selected)) show(p);
      say("وردی شوێن • " + Math.round(c.accuracy) + " مەتر");
    }
  };
  const fail = () => {
    stopFix();
    fix = null;
    fixLayer?.remove();
    sync3();
    say("بۆ پیشاندانی شوێنت مۆڵەتی Location بدە و GPS چالاک بکە.");
  };
  const options = {
    enableHighAccuracy: true,
    maximumAge: 5000,
    timeout: 16000,
  };
  if (ready3) fixWatch = navigator.geolocation.watchPosition(ok, fail, options);
  else navigator.geolocation.getCurrentPosition(ok, fail, options);
}
function hide3() {
  clearTimeout(timer3);
  stopFix();
  const old = scene;
  if (ready3) {
    const p = old.getCenter();
    map.setView([p.lat, p.lng], Math.min(19, Math.round(old.getZoom() + 1)), {
      animate: false,
    });
  }
  scene = null;
  loading3 = ready3 = false;
  markers3 = [];
  old?.remove();
  $("gl").hidden = true;
  $("view3").textContent = "3D";
  $("view3").setAttribute("aria-pressed", "false");
  document.body.classList.remove("three");
  if (selected && watch === null)
    map.fitBounds(line.getBounds().extend(a).extend(b), pad());
  else if (fix && watch !== null) show(fix);
}
function fail3() {
  hide3();
  say("3D نەکرایەوە. نەخشەی 2D بەردەستە.");
}
$("view3").onclick = async () => {
  if (scene || loading3) {
    hide3();
    return;
  }
  if ($("localMode").checked)
    return say("3D پێویستی بە ئینتەرنێتە. ئۆفلاین بکوژێنەوە.");
  fold(true);
  loading3 = true;
  $("view3").textContent = "…";
  timer3 = setTimeout(fail3, 20000);
  try {
    if (!window.maplibregl) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/vendor/maplibre-gl.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    if (!loading3 || scene) return;
    $("gl").hidden = false;
    const gl = (scene = new maplibregl.Map({
      container: "gl",
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: ll(map.getCenter()),
      zoom: Math.max(1, map.getZoom() - 1),
      pitch: 48,
      attributionControl: false,
    }));
    gl.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left",
    );
    gl.on("click", (e) => {
      const p = L.latLng(e.lngLat.lat, e.lngLat.lng);
      if (measure) measurePoint(p);
      else pick(p);
      sync3();
    });
    gl.on("webglcontextlost", () => {
      if (gl === scene) fail3();
    });
    gl.once("load", () => {
      if (gl !== scene) return;
      try {
        for (const id of ["trip", "tape", "alerts"])
          gl.addSource(id, { type: "geojson", data: lineData([]) });
        for (const [id, source, color, width] of [
          ["trip-border", "trip", "white", 10],
          ["trip-line", "trip", "#0075bf", 6],
          ["tape-line", "tape", "#c43178", 4],
        ])
          gl.addLayer({
            id,
            type: "line",
            source,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": color, "line-width": width },
          });
        gl.addLayer({
          id: "alerts-layer",
          type: "circle",
          source: "alerts",
          paint: {
            "circle-radius": 7,
            "circle-color": ["get", "color"],
            "circle-stroke-color": "white",
            "circle-stroke-width": 2,
          },
        });
        ready3 = true;
        loading3 = false;
        clearTimeout(timer3);
        document.body.classList.add("three");
        $("view3").textContent = "2D";
        $("view3").setAttribute("aria-pressed", "true");
        paint3();
        fitScene();
        if (watch === null) locateHere(false);
      } catch {
        fail3();
      }
    });
  } catch {
    fail3();
  }
};
$("here").onclick = () => locateHere(true);
$("overview").onclick = () => {
  fold(true);
  if (ready3) fitScene(true);
  else if (line) map.fitBounds(line.getBounds().extend(a).extend(b), pad());
  else if (b || fix || a) show(b || fix || a);
};
$("shortcut").onclick = () => {
  if (selected) $("watch").click();
  else $("go").click();
};
function compact() {
  const active = watch !== null;
  $("shortcut").hidden = !b || active || !$("panel").hidden;
  $("shortcut").disabled = busy || !!selected?.blocked;
  $("shortcut").textContent = busy
    ? "…"
    : selected
      ? "دەستپێکردن"
      : "ڕێگا بدۆزەوە";
  $("overview").hidden = !selected;
  $("mini").hidden = !selected || active || !$("panel").hidden;
  if (selected)
    $("mini").textContent = selected.blocked
      ? "⚠ ڕێگا داخراوە"
      : distance(selected.distance) +
        " • " +
        Math.ceil(selected.time / 60) +
        " خولەک";
}

const sheet = $("sheet"),
  closeSheet = () => sheet.close();
function tab(id) {
  for (const el of sheet.querySelectorAll(".page")) el.hidden = el.id !== id;
  for (const el of $("tabs").children) {
    el.classList.toggle("active", el.dataset.id === id);
    el.setAttribute("aria-pressed", el.dataset.id === id);
  }
  sheet.scrollTop = 0;
  if (id !== "sound" && window.recReady) finishRec();
  if (id === "traffic") refresh();
  if (id === "sound") voices();
}
for (const el of $("tabs").children) el.onclick = () => tab(el.dataset.id);
tab("travel");
sheet.addEventListener("click", (e) => {
  if (e.target === sheet && e.clientX < sheet.getBoundingClientRect().left)
    closeSheet();
});
$("tools").onclick = () => {
  listPlaces();
  shortcuts();
  historyList();
  modes();
  sheet.showModal();
  tab("travel");
};
function modes() {
  $("modes").replaceChildren();
  for (const o of $("profile").options)
    button($("modes"), o.text, () => {
      if ($("localMode").checked)
        return alert("لە ئۆفلاین تەنها پیادە بەردەستە.");
      if (watch !== null) return alert("سەرەتا گەشت بوەستێنە.");
      $("profile").value = o.value;
      reset();
      modes();
    }).classList.toggle("active", o.selected);
}
function positionText() {
  $("itinerary").hidden = !b;
  $("reverse").disabled = !a || watch !== null;
  if (b) $("coords").textContent = b.lat.toFixed(4) + ", " + b.lng.toFixed(4);
}
$("reverse").onclick = () => {
  if (!a || !b || watch !== null) return;
  const x = a;
  manualStart = true;
  origin(b);
  target(x);
  stops.reverse();
  renderStops();
  route();
};
$("quickGPS").onclick = () => {
  closeSheet();
  gps();
};
$("rescue").onclick = $("quickLost").onclick = () => {
  closeSheet();
  if (!b) {
    fold(false);
    say("سەرەتا مەبەست دیاری بکە.");
    return;
  }
  gps(true, false, watch !== null);
};
$("plan").onclick = () => {
  closeSheet();
  fold(false);
  $("go").click();
};
$("newReport").onclick = () => {
  closeSheet();
  $("report").click();
};
for (const key of [
  "avoidToll",
  "avoidFree",
  "avoidFerry",
  "height",
  "weight",
  "width",
  "rate",
  "live",
]) {
  const el = $(key),
    attr = el.type === "checkbox" ? "checked" : "value";
  el[attr] = read(key, el[attr]);
  el.onchange = () => {
    if (el.type === "number")
      el.value = Math.max(+el.min, Math.min(+el.max, +el.value));
    write(key, el[attr]);
    if (key === "live") refresh();
  };
}
function costing(mode) {
  const prefs = {
    use_tolls: $("avoidToll").checked ? 0 : 0.5,
    use_highways: $("avoidFree").checked ? 0 : 0.5,
    use_ferry: $("avoidFerry").checked ? 0 : 0.5,
  };
  if (mode === "truck")
    for (const key of ["height", "weight", "width"]) prefs[key] = +$(key).value;
  return ["auto", "truck"].includes(mode) ? { [mode]: prefs } : {};
}
function shortcuts() {
  $("shortcuts").replaceChildren();
  for (const key of ["ماڵ", "کار", "شوێنی پارک"]) {
    const el = row("shortcuts"),
      p = read(key, null);
    button(el, key + (p ? " ✓" : ""), () => {
      if (!p) return alert("سەرەتا مەبەست دیاری بکە و + دابگرە.");
      if (watch !== null) return alert("گەشت بوەستێنە.");
      closeSheet();
      target(L.latLng(p));
      show(b);
    });
    button(el, "+", () => {
      if (!b) return alert("مەبەست دیاری بکە.");
      if (!p || confirm("شوێنی هەڵگیراو بگۆڕدرێت؟")) {
        write(key, b);
        shortcuts();
      }
    });
    if (p)
      button(el, "×", () => {
        write(key, null);
        shortcuts();
      });
  }
}
let measure = null;
const ruler = L.polyline([], {
  color: "#b93768",
  dashArray: "6 7",
  weight: 5,
  interactive: false,
}).addTo(map);
function measurePoint(p) {
  if (p) measure.push(p);
  sync3();
  ruler.setLatLngs(measure);
  $("length").textContent = distance(
    measure.reduce((d, x, i) => (i ? d + x.distanceTo(measure[i - 1]) : 0), 0),
  );
}
$("ruler").onclick = () => {
  closeSheet();
  measure = [];
  measurePoint();
  $("measure").hidden = false;
  fold(true);
  say("دوو خاڵ یان زیاتر لەسەر نەخشە هەڵبژێرە.");
};
$("undo").onclick = () => {
  measure.pop();
  measurePoint();
};
$("finish").onclick = () => {
  ruler.setLatLngs([]);
  measure = null;
  sync3();
  $("measure").hidden = true;
  fold(watch !== null);
  say("پێوانە تەواو بوو.");
};
$("export").onclick = () => {
  if (!selected) return alert("سەرەتا ڕێگا بدۆزەوە.");
  const data =
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Rey Min" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>ڕێی من</name><trkseg>' +
    selected.path
      .map((p) => '<trkpt lat="' + p.lat + '" lon="' + p.lng + '"/>')
      .join("") +
    "</trkseg></trk></gpx>";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([data], { type: "application/gpx+xml" }),
  );
  link.download = "Rey-Min.gpx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};
let promptApp;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  promptApp = e;
});
$("install").onclick = async () => {
  if (promptApp) {
    await promptApp.prompt();
    promptApp = null;
  } else alert("لە مێنیوی وێبگەڕ Install app یان Add to Home Screen هەڵبژێرە.");
};
$("full").onclick = async () => {
  try {
    closeSheet();
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    say("شاشەی تەواو بەردەست نییە.");
  }
};
let publicData = [],
  refreshId = 0;
const crowd = L.layerGroup().addTo(map);
async function refresh() {
  const token = ++refreshId;
  crowd.clearLayers();
  $("feed").replaceChildren();
  if (!$("live").checked) {
    $("feedMsg").textContent = "بۆ بینینی ڕاپۆرتەکان هەڵبژاردنەکە چالاک بکە.";
    return;
  }
  try {
    const d = await json("/api/road");
    if (token !== refreshId) return;
    const center = a || map.getCenter();
    publicData = d.rows
      .map((r) => ({
        ...r,
        name: $("kind").options[r.type].value,
        d: center.distanceTo(L.latLng(r)),
      }))
      .sort((a, b) => a.d - b.d);
    $("feedMsg").textContent =
      publicData.length + " ڕاپۆرت • " + new Date().toLocaleTimeString();
    trafficTip();
    for (const f of publicData) {
      const label =
        f.name +
        " • " +
        Math.max(0, Math.floor((Date.now() - f.time) / 60000)) +
        " خولەک لەمەوبەر • " +
        distance(f.d) +
        (f.delay ? " • چاوەڕوانی " + f.delay + " خولەک" : "");
      L.circleMarker(f, {
        radius: 9,
        fillColor: "#ed8719",
        fillOpacity: 1,
        color: "#fff",
        weight: 2,
      })
        .bindTooltip(label)
        .addTo(crowd);
      if (f.id)
        button(
          $("feed"),
          "✓ " + (f.confirmations || 0) + " • پشتڕاستکردنەوە",
          () => confirmReport(f.id),
        );
      button($("feed"), label, () => {
        closeSheet();
        show(L.latLng(f));
      });
    }
  } catch {
    $("feedMsg").textContent = "ڕاپۆرتی گشتی ئێستا بەردەست نییە.";
  }
}
$("refresh").onclick = refresh;
setInterval(() => {
  if (!document.hidden && $("live").checked && navigator.onLine) refresh();
}, 90000);
if ($("live").checked) refresh();
async function publishFlag(f) {
  const type = Array.from($("kind").options).findIndex(
    (o) => o.value === f.name,
  );
  if (
    type < 0 ||
    type > 7 ||
    type === 5 ||
    !confirm(
      "جۆر، کاتی چاوەڕوانی و شوێنی نزیکەیی ئەم ڕاپۆرتە بۆ هەمووان تا دوو کاتژمێر بڵاو بکرێتەوە؟",
    )
  )
    return;
  try {
    const r = await fetch("/api/road", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lat: f.lat,
        lng: f.lng,
        type,
        delay: Math.round(f.delay),
      }),
    });
    if (!r.ok)
      return alert(
        r.status === 429
          ? "یەک خولەک چاوەڕێ بکە."
          : "بڵاو نەکرایەوە. تەنها لە ناوچەی عێراق بەردەستە.",
      );
    $("live").checked = true;
    $("live").onchange();
    alert("ڕاپۆرتەکە بڵاوکرایەوە.");
  } catch {
    alert("پەیوەندی سەرکەوتوو نەبوو.");
  }
}
const categories = {
  بەنزینخانە: "fuel",
  دەرمانخانە: "pharmacy",
  نەخۆشخانە: "hospital",
  چێشتخانە: "restaurant",
  پارکینگ: "parking",
  بانک: "bank",
  کافێ: "cafe",
  بانکۆمات: "atm",
};
const overpass = (query) =>
  json(
    "https://overpass-api.de/api/interpreter?data=" +
      encodeURIComponent("[out:json][timeout:15];" + query),
  );
let nearAt = 0;
for (const [label, kind] of Object.entries(categories))
  button($("near"), label, async () => {
    const c = centerPoint(),
      msg = $("nearMsg");
    $("nearList").replaceChildren();
    if (iqActive) return iqFind(kind, true);
    if (!navigator.onLine || $("localMode").checked)
      return localList(kind, true);
    if (Date.now() - nearAt < 4000) {
      msg.textContent = "چەند چرکەیەک چاوەڕێ بکە.";
      return;
    }
    nearAt = Date.now();
    msg.textContent = "دەگەڕێم…";
    try {
      const d = await overpass(
        "nwr[amenity=" +
          kind +
          "](around:3500," +
          c.lat.toFixed(4) +
          "," +
          c.lng.toFixed(4) +
          ");out center 100;",
      );
      const list = d.elements
        .map((f) => {
          const z = f.center || f,
            p = L.latLng(z.lat, z.lon);
          return {
            p,
            name: f.tags["name:ckb"] || f.tags.name || label,
            d: c.distanceTo(p),
          };
        })
        .sort((a, b) => a.d - b.d)
        .slice(0, 12);
      msg.textContent = list.length
        ? "تا ٣٫٥ کم • " + label
        : "هیچ شوێنێک نەدۆزرایەوە.";
      for (const f of list) result(f.name + " • " + distance(f.d), f.p, true);
    } catch {
      msg.textContent = "گەڕان بەردەست نییە. دواتر هەوڵ بدەوە.";
    }
  });
function result(name, p, near) {
  button($(near ? "nearList" : "results"), name, () => {
    closeSheet();
    pick(p);
    show(p);
    $("results").replaceChildren();
  });
}
const phrases = [
  "بۆ ڕاست",
  "بۆ چەپ",
  "ڕاستەوخۆ",
  "بگەڕێوە",
  "بازنە",
  "نزیکی مەبەستیت",
  "خێرایی لە سنووری دیاریکراو زیاترە",
  "کامێرا",
  "بەرزایی",
  "هێواشکەرەوە",
  "ڕێگای نوێ",
  "ڕووداو",
  "قەرەباڵغی",
];
for (const s of phrases) $("phrase").add(new Option(s, s));
let rec, clip, timer;
function voices() {
  const select = $("speaker");
  select.replaceChildren(new Option("خۆکار • دەنگی کوردی ئەگەر هەبێت", ""));
  for (const v of window.speechSynthesis?.getVoices() || [])
    select.add(new Option(v.name + " • " + v.lang, v.voiceURI));
  select.value = read("speaker", "");
}
$("speaker").onchange = () => write("speaker", $("speaker").value);
window.speechSynthesis?.addEventListener("voiceschanged", voices);
voices();
function silence() {
  clip?.pause();
  window.speechSynthesis?.cancel();
}
function speak(t) {
  silence();
  const k = phrases.find((k) => t.includes(k) && read("audio-" + k, null));
  if (k) {
    clip = new Audio(read("audio-" + k, ""));
    clip.play().catch(() => say("دەنگ نەکرایەوە."));
    return;
  }
  if (!window.speechSynthesis) return say("پێویستت بە تۆمارکردنی دەنگە.");
  const u = new SpeechSynthesisUtterance(translate(t)),
    list = speechSynthesis.getVoices(),
    v =
      list.find((x) => x.voiceURI === $("speaker").value) ||
      list.find((x) => /^(ckb|ku)(-|$)/i.test(x.lang));
  if (v && $("lang").value === "ckb") u.voice = v;
  u.lang = { en: "en-US", ar: "ar-IQ" }[$("lang").value] || v?.lang || "ckb-IQ";
  u.rate = +$("rate").value;
  speechSynthesis.speak(u);
}
$("testVoice").onclick = () => speak("دوای سەد مەتر بۆ ڕاست");
function phraseState() {
  $("audioMsg").textContent = read("audio-" + $("phrase").value, null)
    ? "تۆمار هەیە."
    : "هێشتا تۆمار نەکراوە.";
}
$("phrase").onchange = phraseState;
phraseState();
$("play").onclick = () => speak($("phrase").value);
$("erase").onclick = () => {
  localStorage.removeItem("rey-audio-" + $("phrase").value);
  phraseState();
};
function finishRec() {
  if (rec?.state === "recording") rec.stop();
  rec?.stream.getTracks().forEach((t) => t.stop());
  clearTimeout(timer);
  $("record").textContent = "تۆمارکردن";
  $("phrase").disabled = false;
}
window.recReady = true;
sheet.addEventListener("close", finishRec);
$("record").onclick = async () => {
  if (rec?.state === "recording") return finishRec();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!sheet.open || $("sound").hidden || rec?.state === "recording") {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const name = $("phrase").value;
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => {
      if (!e.data.size) return;
      const reader = new FileReader();
      reader.onload = () => {
        write("audio-" + name, reader.result);
        phraseState();
      };
      reader.readAsDataURL(e.data);
    };
    rec.start();
    $("phrase").disabled = true;
    $("record").textContent = "وەستان";
    $("audioMsg").textContent = "تۆمار دەکرێت • تا ٥ چرکە";
    timer = setTimeout(finishRec, 5000);
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    $("audioMsg").textContent = "مۆڵەتی مایکرۆفۆن یان تۆمارکردن بەردەست نییە.";
  }
};
const offlineRenderer = L.canvas({ padding: 0.5, pane: "tilePane" });
const vector = L.layerGroup().addTo(map);
let packs = [],
  graph = new Map();
function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("rey-offline", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("areas", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function areaStore(method, arg) {
  const conn = await db();
  return new Promise((resolve, reject) => {
    const tx = conn.transaction(
        "areas",
        method === "getAll" ? "readonly" : "readwrite",
      ),
      s = tx.objectStore("areas"),
      r = arg === undefined ? s[method]() : s[method](arg);
    tx.oncomplete = () => {
      resolve(r.result);
      conn.close();
    };
    tx.onabort = () => reject(tx.error);
  });
}
async function loadAreas() {
  packs = await areaStore("getAll");
  $("packs").replaceChildren();
  for (const pack of packs) {
    const el = row("packs");
    button(el, pack.name, () => {
      closeSheet();
      $("localMode").checked = true;
      localChange();
      show(L.latLng(pack.center), 15);
    });
    button(el, "سڕینەوە", async () => {
      await areaStore("delete", pack.id);
      await loadAreas();
    });
  }
  if (!packs.length) $("localMode").checked = false;
  $("offlineMsg").textContent =
    packs.length + " ناوچە هەڵگیراوە • © OpenStreetMap";
  if (!navigator.onLine && packs.length) $("localMode").checked = true;
  localChange();
}
function localChange() {
  if (window.iqLoaded && iqActive) {
    if ($("localMode").checked) toggleIQ(false);
    else return;
  }
  if ($("localMode").checked && (scene || loading3)) hide3();
  vector.clearLayers();
  graph.clear();
  const enabled = $("localMode").checked;
  if (enabled && !packs.length) {
    $("localMode").checked = false;
    $("offlineMsg").textContent = "سەرەتا ناوچەیەک دابگرە.";
    return;
  }
  if (enabled) {
    streets.remove();
    sat.remove();
    $("sat").disabled = true;
    map.attributionControl.addAttribution(
      "© OpenStreetMap contributors · ODbL",
    );
    const renderer = L.canvas({ padding: 0.5, pane: "tilePane" });
    for (const pack of packs)
      for (const way of pack.ways) {
        const path = way.nodes.map(([id, x, y]) => {
          if (!graph.has(id))
            graph.set(id, { p: L.latLng(x, y), edges: new Map() });
          return graph.get(id);
        });
        for (let i = 1; i < path.length; i++) {
          const u = path[i - 1],
            v = path[i];
          u.edges.set(v, way.name);
          v.edges.set(u, way.name);
        }
        const layer = L.polyline(
          path.map((n) => n.p),
          { renderer, color: "#78938d", weight: 2, interactive: false },
        ).addTo(vector);
        layer.bringToBack();
      }
    $("profile").value = "pedestrian";
    $("profile").disabled = true;
    reset();
    say("ئۆفلاین • تەنها پیادە لە ناوچەی داگیراو");
  } else {
    $("profile").disabled = false;
    $("sat").disabled = false;
    if (!map.hasLayer(sat) && !map.hasLayer(streets)) streets.addTo(map);
  }
}
$("localMode").onchange = localChange;
loadAreas().catch(
  () =>
    ($("offlineMsg").textContent = "هەڵگرتنی ناوچە لەم وێبگەڕە بەردەست نییە."),
);
window.addEventListener("offline", () => {
  if (packs.length && watch === null) {
    $("localMode").checked = true;
    localChange();
  }
});
$("download").onclick = async () => {
  if (packs.length >= 8) return alert("سەرەتا ناوچەیەکی کۆن بسڕەوە.");
  if (watch !== null) return alert("سەرەتا گەشت بوەستێنە.");
  const center = centerPoint(),
    name = prompt(
      "ناوی ناوچە",
      center.lat.toFixed(3) + ", " + center.lng.toFixed(3),
    );
  if (!name) return;
  $("download").disabled = true;
  $("offlineMsg").textContent = "داگرتنی شەقامەکانی OSM…";
  try {
    const area =
      "(around:1500," +
      center.lat.toFixed(5) +
      "," +
      center.lng.toFixed(5) +
      ")";
    const data = await overpass(
      '(way[highway~"^(footway|pedestrian|residential|living_street|unclassified|steps|tertiary|secondary|primary|path|service)$"][access!~"^(private|no)$"][foot!~"^(private|no)$"]' +
        area +
        ";node[amenity]" +
        area +
        ";);out body geom;",
    );
    if (data.remark) throw Error();
    const ways = [],
      pois = [];
    for (const f of data.elements) {
      const name = f.tags?.["name:ckb"] || f.tags?.name || "";
      if (
        f.type === "way" &&
        f.geometry?.length > 1 &&
        f.geometry.every(Boolean)
      ) {
        const nodes = f.geometry.map((pt, i) => [f.nodes[i], pt.lat, pt.lon]);
        ways.push({ name, nodes });
        if (name) {
          const [, lat, lng] = nodes[Math.floor(nodes.length / 2)];
          pois.push({ lat, lng, name });
        }
      } else if (f.type === "node")
        pois.push({
          lat: f.lat,
          lng: f.lon,
          name: name || f.tags.amenity,
          kind: f.tags.amenity,
        });
    }
    if (!ways.length) throw Error();
    await areaStore("put", { id: Date.now(), name, ways, pois, center });
    await loadAreas();
  } catch {
    $("offlineMsg").textContent =
      "داگرتن سەرکەوتوو نەبوو. ناوچەکە یان پەیوەندی بپشکنە.";
  } finally {
    $("download").disabled = false;
  }
};
function localList(q, near) {
  const center = centerPoint(),
    list = packs
      .flatMap((p) => p.pois)
      .filter((f) =>
        near ? f.kind === q : f.name.toLowerCase().includes(q.toLowerCase()),
      )
      .map((f) => ({ ...f, d: center.distanceTo(L.latLng(f)) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 15);
  for (const f of list)
    result(f.name + " • " + distance(f.d), L.latLng(f), near);
  $(near ? "nearMsg" : "msg").textContent =
    list.length + " ئەنجامی ناوچەی داگیراو";
}
function offlineRoute(pts) {
  const anchors = pts.map((p) => {
    let best = 120,
      node;
    for (const n of graph.values()) {
      const d = n.p.distanceTo(p);
      if (d < best) {
        node = n;
        best = d;
      }
    }
    if (!node) throw Error();
    return node;
  });
  const chain = [anchors[0]],
    steps = [];
  let length = 0;
  for (let i = 1; i < anchors.length; i++) {
    const start = anchors[i - 1],
      goal = anchors[i],
      prev = new Map(),
      cost = new Map([[start, 0]]),
      queue = new Set([start]);
    while (queue.size) {
      let u,
        low = Infinity;
      for (const n of queue) {
        const score = cost.get(n) + n.p.distanceTo(goal.p);
        if (score < low) {
          u = n;
          low = score;
        }
      }
      if (u === goal) break;
      queue.delete(u);
      for (const v of u.edges.keys()) {
        const d = cost.get(u) + u.p.distanceTo(v.p);
        if (d < (cost.get(v) ?? Infinity)) {
          prev.set(v, u);
          cost.set(v, d);
          queue.add(v);
        }
      }
    }
    if (!cost.has(goal)) throw Error();
    const part = [];
    for (let u = goal; u !== start; u = prev.get(u)) part.push(u);
    chain.push(...part.reverse());
    length += cost.get(goal);
  }
  const path = chain.map((n) => n.p);
  for (let i = 1; i < path.length - 1; i++) {
    const a = map.project(path[i - 1], 17),
      b = map.project(path[i], 17),
      c = map.project(path[i + 1], 17);
    const angle =
        Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x),
      delta = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (Math.abs(delta) > 0.62)
      steps.push({
        index: i,
        label:
          (delta > 0 ? "بۆ ڕاست" : "بۆ چەپ") +
          " " +
          chain[i].edges.get(chain[i + 1]),
      });
  }
  steps.push({ index: path.length - 1, label: "گەیشتن" });
  return [{ path, steps, distance: length, duration: length / 1.2 }];
}

for (const layer of [flags, crowd]) layer.on("layeradd layerremove", sync3);
fold(true);
const shared = parsePoint(new URLSearchParams(location.search).get("at") || "");
if (shared) {
  target(shared);
  show(shared);
}
$("end").onclick = () => $("watch").click();
$("storeTrip").onclick = () => {
  if (!selected) return alert("سەرەتا ڕێگا بدۆزەوە.");
  const { path, steps, duration, distance } = selected;
  try {
    localStorage.setItem(
      "rey-trip",
      JSON.stringify({
        path,
        steps,
        duration,
        distance,
        a,
        b,
        stops,
        mode: profile(),
        date: Date.now(),
      }),
    );
    alert("ڕێگا هەڵگیرا.");
  } catch {
    alert("بۆشایی بەس نییە.");
  }
};
$("openTrip").onclick = () => {
  const t = read("trip", null);
  if (!t) return alert("هیچ ڕێگایەک هەڵنەگیراوە.");
  $("sheet").close();
  target(L.latLng(t.b));
  origin(L.latLng(t.a));
  stops = t.stops.map((p) => L.latLng(p));
  renderStops();
  $("profile").value = t.mode;
  routes = [prepare({ ...t, path: t.path.map((p) => L.latLng(p)) })];
  rank();
  say(
    "ڕێگای هەڵگیراو • " +
      new Date(t.date).toLocaleDateString() +
      " • لەوانەیە گۆڕابێت.",
  );
};
$("deleteTrip").onclick = () => {
  localStorage.removeItem("rey-trip");
  $("sheet").close();
  say("ڕێگای هەڵگیراو سڕایەوە.");
};
async function shareFlag(f) {
  const values = [f.lat, f.lng, f.name, f.time, f.delay];
  const url =
    location.origin +
    location.pathname +
    "#report=" +
    encodeURIComponent(JSON.stringify(values));
  try {
    if (navigator.share)
      await navigator.share({ title: "ڕاپۆرت • ڕێی من", url });
    else prompt("لینکی ڕاپۆرت", url);
  } catch {}
}
if (location.hash.startsWith("#report=")) {
  try {
    const [lat, lng, name, time, delay] = JSON.parse(
      decodeURIComponent(location.hash.slice(8)),
    );
    if (
      [lat, lng, time, delay].every(Number.isFinite) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      delay >= 0 &&
      delay <= 240 &&
      time <= Date.now() &&
      Date.now() - time < 86400000 &&
      Array.from($("kind").options).some((opt) => opt.value === name)
    ) {
      show(L.latLng(lat, lng));
      if (
        confirm(
          "ڕاپۆرتی پشتڕاستنەکراوەی " +
            name +
            "، " +
            delay +
            " خولەک • زیاد بکرێت؟",
        )
      ) {
        reports.push({ lat, lng, name, time, delay });
        drawFlags();
      }
    } else say("ڕاپۆرتەکە کۆنە یان دروست نییە.");
  } catch {
    say("لینکی ڕاپۆرت دروست نییە.");
  }
}
if (
  "serviceWorker" in navigator &&
  !navigator.userAgent.includes("ReyMinAndroid")
)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => say("بەشی بێ ئینتەرنێت بەردەست نییە."));
