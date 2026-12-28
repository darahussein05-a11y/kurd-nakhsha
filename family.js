const enc = new TextEncoder(),
  hex = (b) =>
    Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join(
      "",
    ),
  b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))),
  bytes = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
let broadcast, viewer;
async function locationApi(body) {
  const r = await fetch("/api/family", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw Error();
  return r.json();
}
async function endShare() {
  const old = broadcast;
  broadcast = null;
  $("stopShare").hidden = true;
  $("startShare").disabled = false;
  $("shareURL").hidden = true;
  $("shareURL").value = "";
  $("shareStatus").textContent = "هاوبەشکردن وەستا.";
  if (!old) return;
  clearTimeout(old.timer);
  clearInterval(old.keep);
  navigator.geolocation.clearWatch(old.watch);
  try {
    await old.pending?.catch(() => {});
    await locationApi({ id: old.id, write: old.write, end: true });
  } catch {
    $("shareStatus").textContent = "وەستا. دوا شوێن تا ٩٠ چرکە دەمێنێتەوە.";
  }
}
$("stopShare").onclick = endShare;
$("startShare").onclick = async () => {
  if (
    broadcast ||
    !navigator.geolocation ||
    !confirm(
      "هەر کەسێک ئەم لینکەی پێ بگات شوێنت دەبینێت. تەنها بۆ کەسی متمانەپێکراو بینێرە. دەست پێ بکات؟",
    )
  )
    return;
  $("startShare").disabled = true;
  try {
    const write = hex(crypto.getRandomValues(new Uint8Array(32))),
      id = hex(await crypto.subtle.digest("SHA-256", enc.encode(write))),
      raw = crypto.getRandomValues(new Uint8Array(32)),
      key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
        "encrypt",
      ]);
    const until = Date.now() + Number($("minutes").value) * 60000,
      session = (broadcast = { write, id, until, last: 0 });
    const url = location.origin + "/#family=" + id + "." + b64(raw);
    $("shareStatus").textContent = "چاوەڕێی GPS…";
    $("stopShare").hidden = false;
    session.timer = setTimeout(endShare, until - Date.now());
    const update = async (pos) => {
      if (
        session !== broadcast ||
        Date.now() >= until ||
        session.last > Date.now() - 10000 ||
        pos.coords.accuracy > 100 ||
        pos.timestamp < Date.now() - 30000
      )
        return;
      session.last = Date.now();
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12)),
          data = await crypto.subtle.encrypt(
            { name: "AES-GCM", iv },
            key,
            enc.encode(
              JSON.stringify({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                until,
                t: Date.now(),
              }),
            ),
          );
        if (session !== broadcast) return;
        await (session.pending = locationApi({
          id,
          write,
          until,
          iv: b64(iv),
          data: b64(data),
        }));
        if (session !== broadcast) return;
        $("shareURL").hidden = false;
        $("shareURL").value = url;
        $("shareStatus").textContent =
          "لینکەکە کۆپی بکە • تا " + new Date(until).toLocaleTimeString();
      } catch {
        if (session === broadcast)
          $("shareStatus").textContent = "نەتوانرا شوێن نوێ بکرێتەوە.";
      }
    };
    session.keep = setInterval(() => {
      if (
        session === broadcast &&
        Date.now() < until &&
        Date.now() - session.last > 20000
      )
        navigator.geolocation.getCurrentPosition(update, () => {}, {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 20000,
        });
    }, 30000);
    session.watch = navigator.geolocation.watchPosition(
      update,
      (err) => {
        if (err.code === 3) return;
        if (session === broadcast) {
          endShare();
          $("shareStatus").textContent = "GPS بەردەست نییە.";
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
    );
  } catch {
    endShare();
  }
};
$("shareURL").onclick = async (e) => {
  e.target.select();
  try {
    await navigator.clipboard.writeText(e.target.value);
    $("shareStatus").textContent = "لینک کۆپی کرا.";
  } catch {}
};
window.addEventListener("pagehide", () => {
  if (broadcast) endShare();
});
async function followLink() {
  if (!location.hash.startsWith("#family=")) return;
  const [id, raw] = location.hash.slice(8).split(".");
  history.replaceState(null, "", location.pathname);
  if (!/^[a-f0-9]{64}$/.test(id) || !raw) return;
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(raw),
    "AES-GCM",
    false,
    ["decrypt"],
  );
  let first = true;
  async function poll() {
    try {
      const d = await locationApi({ id });
      const p = JSON.parse(
        new TextDecoder().decode(
          await crypto.subtle.decrypt(
            { iv: bytes(d.iv), name: "AES-GCM" },
            key,
            bytes(d.data),
          ),
        ),
      );
      if (Date.now() > p.until || Date.now() - p.t > 90000) throw Error();
      if (!viewer)
        viewer = L.circleMarker(p, {
          radius: 12,
          color: "white",
          fillOpacity: 1,
          fillColor: "#883ec9",
        })
          .bindTooltip("خێزان", { permanent: true })
          .addTo(map);
      viewer.setLatLng(p);
      if (first) show(L.latLng(p));
      first = false;
      say("خێزان • " + new Date(p.t).toLocaleTimeString());
      sync3();
      setTimeout(poll, 15000);
    } catch {
      viewer?.remove();
      viewer = null;
      sync3();
      say("لینکەکە وەستاوە یان شوێن بەردەست نییە.");
    }
  }
  await poll();
}
followLink().catch(() => say("لینکی نادروست"));
