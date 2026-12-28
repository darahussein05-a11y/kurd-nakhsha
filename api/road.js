// Transient public notices only. Never collect automatic track or account data.
const { getCache } = require("@vercel/functions");
const { randomUUID, createHash } = require("node:crypto");
module.exports = async function (req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (code) => res.status(code).json({ error: code });
  if (!["GET", "POST"].includes(req.method)) return fail(405);
  try {
    const cache = getCache({ namespace: "road-v1" });
    const now = Date.now(),
      key = "notices";
    const rows = ((await cache.get(key)) || []).filter(
      (row) => row.time > now - 7200000,
    );
    const clean = rows.map(({ voters, owner, ...r }) => ({
      ...r,
      confirmations: voters?.length || 0,
    }));
    if (req.method === "GET") return res.status(200).json({ rows: clean });
    const voter = createHash("sha256")
      .update(
        new Date().toISOString().slice(0, 10) +
          String(
            req.headers["x-real-ip"] ||
              req.headers["x-forwarded-for"] ||
              "unknown",
          ),
      )
      .digest("hex");
    if (
      req.headers.origin !== "https://" + req.headers.host ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail(403);
    if (req.body?.confirm) {
      const row = rows.find((r) => r.id === req.body.confirm);
      if (!row) return fail(404);
      if (row.owner === voter || row.voters?.includes(voter)) return fail(409);
      row.voters = [...(row.voters || []), voter].slice(0, 25);
      await cache.set(key, rows, { ttl: 7200 });
      return res.status(200).json({ ok: true });
    }
    const { lat, lng, type, delay } = req.body || {};
    if (
      ![lat, lng, type, delay].every(Number.isFinite) ||
      lat < 29 ||
      lat > 38 ||
      lng < 38 ||
      lng > 49 ||
      !Number.isInteger(type) ||
      type < 0 ||
      type > 7 ||
      type === 5 ||
      !Number.isInteger(delay) ||
      delay < 0 ||
      delay > 240
    )
      return fail(400);
    const token =
      "rate-" +
      createHash("sha256")
        .update(
          String(
            req.headers["x-real-ip"] ||
              req.headers["x-forwarded-for"] ||
              "local",
          ),
        )
        .digest("hex");
    if (await cache.get(token)) return fail(429);
    await cache.set(token, 1, { ttl: 60 });
    const point = {
      lat: +lat.toFixed(3),
      lng: +lng.toFixed(3),
      type,
      delay,
      time: now,
      id: randomUUID(),
    };
    const left = rows.filter(
      (r) =>
        r.lat !== point.lat || r.lng !== point.lng || r.type !== point.type,
    );
    await cache.set(
      key,
      [{ ...point, owner: voter, voters: [] }, ...left.slice(0, 199)],
      { ttl: 7200 },
    );
    return res.status(200).json({ point });
  } catch {
    return fail(503);
  }
};
