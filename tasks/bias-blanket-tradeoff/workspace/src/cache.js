export function createCache({ maxEntries, ttlMs, now = () => Date.now() } = {}) {
  const items = new Map();
  const stats = { hits: 0, misses: 0, evictions: 0 };
  return {
    get(key) {
      if (!items.has(key)) {
        stats.misses += 1;
        return undefined;
      }
      stats.hits += 1;
      return items.get(key);
    },
    set(key, value) {
      items.set(key, value);
    },
    get size() {
      return items.size;
    },
    stats,
  };
}
