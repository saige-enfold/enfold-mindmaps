/* Presence helpers for the people-here bar.
   Works in the browser and in Node tests. */
(function (root) {
  const STALE_MS = 45000;
  const BEAT_MS = 10000;
  const FUTURE_SKEW_MS = 120000;

  function personKey(p) {
    const n = p && typeof p.name === 'string' ? p.name.trim().toLowerCase() : '';
    return n || ('id:' + (p && p.id || ''));
  }

  function stamp(p) {
    if (!p || typeof p !== 'object') return null;
    const t = typeof p.t === 'number' ? p.t : Number(p.t);
    return Number.isFinite(t) ? t : null;
  }

  function isFresh(p, now, staleMs) {
    const t = stamp(p);
    if (t == null) return false;
    const age = (now == null ? Date.now() : now) - t;
    if (age > (staleMs == null ? STALE_MS : staleMs)) return false;
    if (t - (now == null ? Date.now() : now) > FUTURE_SKEW_MS) return false;
    return true;
  }

  function parsePresence(raw) {
    return Object.entries(raw || {}).map(([k, v]) => ({
      ...(v && typeof v === 'object' ? v : {}),
      id: k
    }));
  }

  function named(p) {
    return typeof p.name === 'string' && !!p.name.trim();
  }

  function liveSessions(entries, now, staleMs) {
    return (entries || []).filter(p => named(p) && isFresh(p, now, staleMs));
  }

  function dedupePeople(sessions, self) {
    const out = [];
    const seen = new Set();
    if (self) {
      seen.add(personKey(self));
      out.push(self);
    }
    const best = new Map();
    for (const p of sessions || []) {
      const k = personKey(p);
      if (self && seen.has(k)) continue;
      const prev = best.get(k);
      if (!prev || (stamp(p) || 0) >= (stamp(prev) || 0)) best.set(k, p);
    }
    const emitted = new Set();
    for (const p of sessions || []) {
      const k = personKey(p);
      if (self && k === personKey(self)) continue;
      if (emitted.has(k)) continue;
      const pick = best.get(k);
      if (!pick) continue;
      emitted.add(k);
      out.push(pick);
    }
    return out;
  }

  function staleIds(raw, now, keepId, staleMs) {
    const ids = [];
    for (const [k, v] of Object.entries(raw || {})) {
      if (keepId && k === keepId) continue;
      if (!isFresh(v, now, staleMs)) ids.push(k);
    }
    return ids;
  }

  root.EnfoldPresence = {
    STALE_MS,
    BEAT_MS,
    personKey,
    isFresh,
    parsePresence,
    liveSessions,
    dedupePeople,
    staleIds
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
