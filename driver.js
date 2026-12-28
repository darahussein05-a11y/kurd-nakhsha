let heading = 0,
  goodFix = null,
  parkPoint = null,
  driveMinutes = 0,
  previousSpeed = 0,
  carLayer = null,
  tripStarted = 0;
const optionKeys = [
  "rotate",
  "autoZoom",
  "autoNight",
  "car",
  "accessible",
  "park",
  "history",
  "consumption",
  "price",
  "lang",
];
for (const key of optionKeys) {
  const el = $(key),
    p = el.type === "checkbox" ? "checked" : "value";
  el[p] = read("v5-" + key, el[p]);
  el.addEventListener("change", () => {
    if (el.type === "number")
      el.value = Math.max(+el.min, Math.min(+el.max, +el.value || 0));
    write("v5-" + key, el[p]);
    if (key === "lang") location.reload();
    if (key === "autoNight") night();
    if (key === "accessible" && el.checked) {
      $("access").checked = true;
      $("access").onchange();
      $("voice").checked = true;
      $("voice").onchange();
      $("profile").value = "pedestrian";
      $("profile").onchange();
    }
    if (key === "history" && !el.checked) {
      write("visits", []);
      historyList();
    }
    if (key === "park" && !el.checked) parkPoint = null;
    if (selected) fuel(selected);
  });
}
function night() {
  const hour = new Date().getHours();
  document.body.classList.toggle(
    "dark",
    $("autoNight").checked ? hour >= 18 || hour < 6 : $("dark").checked,
  );
}
night();
setInterval(night, 60000);
function fuel(r) {
  const usage = +$("consumption").value,
    cost = +$("price").value,
    l = (r.distance / 100000) * usage;
  $("fuel").textContent =
    usage && ["auto", "truck"].includes(profile())
      ? "≈ " +
        l.toFixed(2) +
        " L" +
        (cost ? " • " + Math.round(l * cost).toLocaleString() + " IQD" : "")
      : "";
  const delta = Math.round(
    (Math.max(...routes.map((x) => x.time)) - r.time) / 60,
  );
  $("savings").textContent =
    delta > 0 ? "≈ " + delta + " خولەک کەمتر لە هێواشترین ڕێگا" : "";
}
function remember() {
  if (!$("history").checked || !b) return;
  const list = read("visits", []),
    item = list.find((x) => b.distanceTo(L.latLng(x)) < 50) || {
      lat: b.lat,
      lng: b.lng,
      n: 0,
      name: $("q").value.trim() || b.lat.toFixed(4) + ", " + b.lng.toFixed(4),
    };
  item.n++;
  write(
    "visits",
    [item, ...list.filter((x) => x !== item)]
      .sort((x, y) => y.n - x.n)
      .slice(0, 12),
  );
}
function historyList() {
  $("visits").replaceChildren();
  for (const f of read("visits", []))
    button($("visits"), f.name + " × " + f.n, () => {
      closeSheet();
      pick(L.latLng(f));
      show(L.latLng(f));
    });
}
function voiceAction(input) {
  const s = input.trim().toLowerCase();
  if (/ماڵ|البيت|المنزل|go home/.test(s)) {
    const h = read("ماڵ", null);
    if (!h) {
      say("سەرەتا ماڵ دیاری بکە.");
      return true;
    }
    target(L.latLng(h));
    gps(true);
    return true;
  }
  if (/ون کرد|ونکرد|ضعت|lost/.test(s)) {
    $("quickLost").click();
    return true;
  }
  if (/چەند خولەک|چەند دەق|كم دقيقة|how long/.test(s)) {
    const t = selected
      ? (driveMinutes || Math.ceil(selected.time / 60)) + " خولەک"
      : "مەبەست دیاری بکە.";
    say(t);
    speak(t);
    return true;
  }
  if (/بەنزین|وقود|بنزين|gas station|petrol/.test(s)) {
    $("tools").click();
    tab("local");
    $("near").firstElementChild.click();
    return true;
  }
  return false;
}
function bearing(p, q) {
  const y = q.lat - p.lat,
    x = (q.lng - p.lng) * Math.cos((p.lat * Math.PI) / 180);
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}
function checkPoint(p, c, t) {
  if (
    goodFix &&
    t > goodFix.t &&
    t - goodFix.t < 15000 &&
    p.distanceTo(goodFix.p) >
      Math.max(120, (75 * (t - goodFix.t)) / 1000 + goodFix.acc + c.accuracy)
  ) {
    say("بازدانی GPS • چاوەڕێی پێوانەی نوێ");
    return false;
  }
  if (Number.isFinite(c.heading) && c.heading >= 0 && c.speed > 1)
    heading = c.heading;
  else if (
    goodFix &&
    p.distanceTo(goodFix.p) > Math.max(6, c.accuracy) &&
    p.distanceTo(goodFix.p) < 500
  )
    heading = bearing(goodFix.p, p);
  goodFix = { p, t, acc: c.accuracy };
  return true;
}
const carHTML = '<div class="autoBody"><i></i><b></b></div>';
function carIcon(angle) {
  return (
    '<div class="vehicle" style="transform:rotate(' +
    angle +
    'deg)">' +
    carHTML +
    "</div>"
  );
}
function isDriving() {
  return (
    watch !== null && $("car").checked && ["auto", "truck"].includes(profile())
  );
}
function renderVehicle() {
  carLayer?.remove();
  carLayer = null;
  if (!fix) return;
  if (isDriving()) {
    fixLayer?.remove();
    carLayer = L.marker(fix, {
      icon: L.divIcon({
        className: "carMarker",
        html: carIcon(heading),
        iconSize: [32, 50],
      }),
      interactive: false,
      zIndexOffset: 1200,
    }).addTo(map);
  } else if (fixLayer && !map.hasLayer(fixLayer)) fixLayer.addTo(map);
}
function driveFollow(speed) {
  const current = speed || 0;
  if ($("park").checked && ["auto", "truck"].includes(profile()) && fix) {
    if (current >= 15) {
      previousSpeed = current;
      parkPoint = null;
    }
    if (
      previousSpeed >= 15 &&
      current < 4 &&
      speed !== null &&
      goodFix?.acc <= 25
    )
      parkPoint = fix;
  }
  if (!$("follow").checked) return;
  const zoom = $("autoZoom").checked
    ? current > 90
      ? 14
      : current > 55
        ? 15
        : current > 25
          ? 16
          : 17
    : 16;
  if (ready3) {
    scene.jumpTo({
      center: ll(a),
      zoom: zoom - 0.5,
      pitch: 53,
      bearing: $("rotate").checked ? heading : 0,
      padding: mapInsets(),
    });
  } else show(a, zoom);
}
function saveParking() {
  if ($("park").checked && parkPoint) {
    write("شوێنی پارک", parkPoint);
    $("parkingInfo").textContent =
      "شوێنی پارکی خەمڵێنراو • " + new Date().toLocaleTimeString();
  }
  previousSpeed = 0;
  parkPoint = null;
}
function driverPanel(r, pos, remaining, next, speed, limit) {
  const mins = Math.ceil(
    (r.time * remaining) / Math.max(1, r.dist.at(-1)) / 60,
  );
  driveMinutes = mins;
  const eta = new Date(Date.now() + 60000 * mins).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const on = r.steps.filter((s) => r.dist[s.index] <= pos + 8).at(-1);
  $("driveSpeed").textContent = speed ?? "–";
  $("roadLimit").textContent = limit || "–";
  $("roadLimit").hidden = !limit;
  $("driveSpeed").classList.toggle("fast", limit > 0 && speed > limit);
  $("turnArrow").textContent = next?.arrow || "↑";
  $("roadNow").textContent = on?.street || "—";
  $("roadNext").textContent = next?.street || next?.label || "—";
  $("eta").textContent =
    eta + " • " + distance(remaining) + " • " + mins + " min";
  $("dashboard").hidden = false;
  if (r.bends?.length && speed > 25) {
    const bend = r.bends.find(
      (i) => r.dist[i] - pos > 110 && r.dist[i] - pos < 280,
    );
    if (bend && !r.warnedBends?.has(bend)) {
      (r.warnedBends ??= new Set()).add(bend);
      announce("پێچی توند • " + distance(r.dist[bend] - pos), "curve" + bend);
      alertTime = Date.now();
    }
  }
}
function arrow(t) {
  return /بگەڕێوە/.test(t)
    ? "↶"
    : /بازنە/.test(t)
      ? "⟳"
      : /ڕاستەوخۆ/.test(t)
        ? "↑"
        : /ڕاست/.test(t)
          ? "↱"
          : /چەپ/.test(t)
            ? "↰"
            : /گەیشتن/.test(t)
              ? "⚑"
              : "↑";
}
function prepareBends(r) {
  r.bends = [];
  for (let i = 1; i < r.path.length - 1; i++) {
    if (r.dist[i] - r.dist[i - 1] < 10 || r.dist[i + 1] - r.dist[i] < 10)
      continue;
    const diff = Math.abs(
      ((bearing(r.path[i - 1], r.path[i]) -
        bearing(r.path[i], r.path[i + 1]) +
        540) %
        360) -
        180,
    );
    if (diff > 47 && diff < 150 && !r.steps.some((s) => s.index === i))
      r.bends.push(i);
  }
  for (const s of r.steps) s.arrow = arrow(s.label);
}
function delayInfo(r) {
  if (!$("live").checked) return 0;
  return publicData
    .filter(
      (f) =>
        Date.now() - f.time < 7200000 &&
        f.confirmations > 0 &&
        nearest(L.latLng(f), r).m < 65 &&
        !reports.some(
          (o) => o.name === f.name && L.latLng(o).distanceTo(f) < 90,
        ),
    )
    .reduce(
      (d, f) => d + 60 * Math.min(90, f.delay || (f.type === 0 ? 30 : 0)),
      0,
    );
}
async function confirmReport(id) {
  if (!confirm("ئەم دۆخەت بە چاوی خۆت بینیوە؟")) return;
  try {
    const r = await fetch("/api/road", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: id }),
    });
    if (!r.ok) throw Error();
    refresh();
  } catch {
    alert("پشتڕاستکردنەوە دووبارەیە یان بەردەست نییە.");
  }
}
function trafficTip() {
  if (!selected || routes.length < 2) return;
  const adjusted = (r) => r.time - (r.community || 0) + delayInfo(r);
  const alt = routes
    .filter((r) => !r.blocked && r !== selected)
    .sort((a, b) => adjusted(a) - adjusted(b))[0];
  const saved = alt ? Math.floor((adjusted(selected) - adjusted(alt)) / 60) : 0;
  $("suggestion").hidden = saved < 1;
  if (saved > 0) {
    $("suggestion").textContent = "ڕێگای تر • " + saved + " خولەک کەمتر";
    $("suggestion").onclick = () => {
      if (routes.includes(alt)) {
        selectRoute(alt);
        $("suggestion").hidden = true;
      }
    };
  }
}
$("repeat").onclick = () =>
  speak($("guide").textContent || $("stats").textContent);
$("orient").onclick = () => {
  if (!ready3) $("view3").click();
  $("rotate").checked = true;
  write("v5-rotate", true);
  $("follow").checked = true;
  write("follow", true);
};
