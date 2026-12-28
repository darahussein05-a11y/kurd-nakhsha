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
  am?.remove();
  am = marker(p, "١", "#225eca");
}
function fold(v) {
  $("panel").hidden = v;
  $("fold").textContent = v ? "+" : "−";
  $("fold").setAttribute("aria-expanded", String(!v));
}
$("fold").onclick = () => fold(!$("panel").hidden);
function choose(t) {
  action = t;
  for (const name of ["via", "start", "report"])
    $(name).classList.toggle("active", t === name);
}
function stop() {
  loc++;
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  wake?.release();
  wake = null;
  window.speechSynthesis?.cancel();
  miss = 0;
  $("watch").textContent = "دەستپێکردنی گەشت";
  $("end").hidden = true;
  $("guide").hidden = true;
  $("speed").textContent = "";
  fold(false);
}
function reset() {
  stop();
  rev++;
  busy = false;
  overlays.clearLayers();
  line = selected = null;
  routes = [];
  $("trip").hidden = true;
  choose("");
  search++;
  $("results").replaceChildren();
}
function target(p) {
  reset();
  b = p;
  bm?.remove();
  bm = marker(p, "٢", "#bc4504");
  say(a ? "ئێستا ڕێگا بدۆزەوە." : "شوێنی خۆت یان خاڵی دەستپێک دیاری بکە.");
}
function renderStops() {
  points.clearLayers();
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
    origin(p);
    say(b ? "ئێستا ڕێگا بدۆزەوە." : "مەبەست دیاری بکە.");
  } else target(p);
}
map.on("click", (e) => pick(e.latlng));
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
  say("دەگەڕێم…");
  try {
    const center = map.getCenter(),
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
    const R = window.SpeechRecognition || window.webkitSpeechRecognition,
      r = new R();
    r.lang = "ckb-IQ";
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
  if (mode !== "auto") return valhalla(pts, mode);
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
          return { index, label: turn(s.maneuver) + " " + s.name };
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
  return r;
}
function rank() {
  for (const r of routes) {
    const nearby = reports.filter(
      (f) => Date.now() - f.time < 86400000 && nearest(L.latLng(f), r).m < 32,
    );
    r.blocked = nearby.some((f) => f.name === "ڕێگای داخراو");
    r.time = r.duration + nearby.reduce((x, f) => x + 60 * f.delay, 0);
  }
  const mode = $("mode").value,
    min = Math.min(...routes.filter((r) => !r.blocked).map((r) => r.time));
  const score = (r) =>
    mode === "smart"
      ? r.time <= min * 1.15
        ? r.distance
        : 1e9 + r.time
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
  for (const s of r.steps) {
    let li = document.createElement("li");
    li.textContent = s.label;
    $("steps").append(li);
  }
  say(r.blocked ? "ڕێگایەکی تر هەڵبژێرە." : "ڕێگا ئامادەیە.");
  if (watch === null)
    map.fitBounds(line.getBounds().extend(a).extend(b), pad());
}
async function route() {
  if (!b) return say("سەرەتا مەبەست دیاری بکە.");
  if (!a) return gps(true);
  const id = ++rev;
  busy = true;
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
  } catch {
    if (id === rev)
      say(
        line
          ? "نوێکردنەوە نەکرا. ڕێگای پێشوو ماوەتەوە."
          : "ڕێگا نەدۆزرایەوە. خاڵەکان یان ئینتەرنێت بپشکنە.",
      );
  } finally {
    if (id === rev) busy = false;
  }
}
function announce(t, key) {
  $("guide").hidden = false;
  $("guide").textContent = t;
  if (key === spoken) return;
  spoken = key;
  if ($("access").checked) navigator.vibrate?.(150);
  if ($("voice").checked && window.speechSynthesis) {
    let u = new SpeechSynthesisUtterance(t);
    u.lang = "ckb-IQ";
    const voice = speechSynthesis
      .getVoices()
      .find((v) => /^(ckb|ku)(-|$)/i.test(v.lang));
    if (voice) u.voice = voice;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }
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
  if ($("follow").checked) show(a, 16);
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
  const next = r.steps.find((s) => s.index > 0 && r.dist[s.index] > pos + 10);
  const estimated =
    profile() === "auto" && c.accuracy < 18 ? speedAt(a, r, progress) : 0;
  const limit = +$("limit").value || estimated;
  if (estimated && !+$("limit").value)
    $("speed").textContent += " • ~" + estimated;
  if (speed !== null && limit > 0 && speed > limit) {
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
function gps(run = false, track = false) {
  if (!navigator.geolocation) return say("شوێن بە دەستی دیاری بکە.");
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
    if (!track) {
      if (!run) reset();
      origin(p);
      if (run) route();
      else {
        say("وردی شوێن نزیکەی " + Math.round(c.accuracy) + " مەترە.");
        show(a);
      }
      return;
    }
    origin(p);
    navigate(c);
  }
  function fail() {
    if (token === loc) {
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
  if (watch === null && !selected?.blocked) gps(false, true);
  else {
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
    if (k === "voice" && el.checked) {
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
  const p = map.getCenter(),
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
  const on = map.hasLayer(streets);
  map.removeLayer(on ? streets : sat);
  (on ? sat : streets).addTo(map);
  $("sat").textContent = on ? "شەقام" : "مانگ";
  if (on) {
    if (map.getZoom() > 12) map.setZoom(12);
    say("وێنەی ئەرشیفی Landsat • ساڵی ٢٠٠٠");
  } else say("نەخشەی شەقام");
};
let scene;
$("scene").onclose = () => {
  scene?.remove();
  scene = null;
};
$("view3").onclick = async () => {
  const dialog = $("scene");
  dialog.showModal();
  try {
    if (!window.maplibregl) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css";
      document.head.append(css);
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    if (!dialog.open || scene) return;
    const p = b || map.getCenter(),
      gl = (scene = new maplibregl.Map({
        container: "gl",
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [p.lng, p.lat],
        pitch: 58,
        zoom: 16,
        bearing: -20,
      }));
    gl.addControl(new maplibregl.NavigationControl(), "top-left");
    gl.on("load", () => {
      if (selected)
        gl.addLayer({
          id: "route",
          type: "line",
          source: {
            type: "geojson",
            data: {
              type: "LineString",
              coordinates: selected.path.map((p) => [p.lng, p.lat]),
            },
          },
          paint: { "line-color": "#0083c4", "line-width": 6 },
        });
      if (b) new maplibregl.Marker().setLngLat([b.lng, b.lat]).addTo(gl);
    });
  } catch {
    dialog.close();
    say("دیمەنی 3D لەم وێبگەڕە بەردەست نییە.");
  }
};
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
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => say("بەشی بێ ئینتەرنێت بەردەست نییە."));
