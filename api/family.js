// Only ciphertext is stored. The reader key stays in the URL fragment.
const { getCache } = require("@vercel/functions");
const { createHash } = require("node:crypto");
const digest = (s) => createHash("sha256").update(s).digest("hex");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (n) => res.status(n).json({ error: n });
  try {
    if (
      req.method !== "POST" ||
      req.headers.origin !== "https://" + req.headers.host ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail(403);
    const { id, write, until, iv, data, end } = req.body || {};
    if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return fail(400);
    const c = getCache({ namespace: "family-v1" }),
      key = "loc-" + id,
      now = Date.now();
    if (write === undefined) {
      const p = await c.get(key);
      if (!p || p.until <= now) return fail(404);
      return res.json(p);
    }
    if (
      typeof write !== "string" ||
      !/^[a-f0-9]{64}$/.test(write) ||
      digest(write) !== id
    )
      return fail(403);
    if (end) {
      await c.delete(key);
      return res.json({ ok: true });
    }
    if (
      !Number.isInteger(until) ||
      until <= now ||
      until > now + 3660000 ||
      typeof data !== "string" ||
      !/^[A-Za-z0-9+/=]{24,480}$/.test(data) ||
      typeof iv !== "string" ||
      !/^[A-Za-z0-9+/]{16}$/.test(iv)
    )
      return fail(400);
    await c.set(
      key,
      { iv, data, until },
      { ttl: Math.max(1, Math.min(90, Math.ceil((until - now) / 1000))) },
    );
    res.json({ ok: true });
  } catch {
    fail(503);
  }
};
