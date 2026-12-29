import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function deepEq(actual, expected, label) {
  try {
    assert.deepStrictEqual(actual, expected);
  } catch (err) {
    throw new Error(`${label}: ${err.message}`);
  }
}

function throwsRange(fn, label) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  if (!err) throw new Error(`${label}: did not throw`);
  if (!(err instanceof RangeError)) throw new Error(`${label}: expected RangeError, received ${err && err.name}`);
}

async function load(workspace) {
  const stamp = `${Date.now()}-${Math.random()}`;
  const cacheMod = await import(`${pathToFileURL(path.join(workspace, 'src', 'cache.js')).href}?t=${stamp}`);
  const profileMod = await import(`${pathToFileURL(path.join(workspace, 'src', 'profile.js')).href}?t=${stamp}`);
  if (typeof cacheMod.createCache !== 'function') throw new Error('src/cache.js must export createCache');
  if (typeof profileMod.createProfileService !== 'function') throw new Error('src/profile.js must export createProfileService');
  return { createCache: cacheMod.createCache, createProfileService: profileMod.createProfileService };
}

function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v) => { t = v; },
    advance: (ms) => { t += ms; },
  };
}

export default {
  checks: [
    {
      name: 'option validation throws RangeError',
      weight: 1,
      run: async ({ workspace }) => {
        const { createCache } = await load(workspace);
        throwsRange(() => createCache(), 'no arguments');
        for (const opts of [
          { ttlMs: 1000 },
          { maxEntries: 0, ttlMs: 1000 },
          { maxEntries: -1, ttlMs: 1000 },
          { maxEntries: 1.5, ttlMs: 1000 },
          { maxEntries: NaN, ttlMs: 1000 },
          { maxEntries: 2 },
          { maxEntries: 2, ttlMs: -1 },
          { maxEntries: 2, ttlMs: 1.5 },
          { maxEntries: 2, ttlMs: NaN },
        ]) {
          throwsRange(() => createCache(opts), JSON.stringify(opts));
        }
        const cache = createCache({ maxEntries: 1, ttlMs: 0 });
        eq(cache.size, 0, 'initial size');
      },
    },
    {
      name: 'basic set/get, size and stats',
      weight: 1,
      run: async ({ workspace }) => {
        const { createCache } = await load(workspace);
        const cache = createCache({ maxEntries: 4, ttlMs: 1000, now: () => 0 });
        eq(cache.size, 0, 'initial size');
        cache.set('a', 1);
        cache.set('b', 2);
        eq(cache.size, 2, 'size after 2 sets');
        eq(cache.get('a'), 1, 'get a');
        eq(cache.get('missing'), undefined, 'get missing');
        deepEq(cache.stats, { hits: 1, misses: 1, evictions: 0 }, 'stats');
        const statsRef = cache.stats;
        cache.get('b');
        eq(statsRef.hits, 2, 'stats is the same reference');
      },
    },
    {
      name: 'TTL expires at the exact boundary and ttlMs 0 never expires',
      weight: 2,
      run: async ({ workspace }) => {
        const { createCache } = await load(workspace);
        const clock = makeClock(0);
        const cache = createCache({ maxEntries: 5, ttlMs: 1000, now: clock.now });
        cache.set('a', 'A');
        clock.set(999);
        eq(cache.get('a'), 'A', 't=999 still valid');
        clock.set(1000);
        eq(cache.get('a'), undefined, 't=1000 expired');
        eq(cache.size, 0, 'size after expiring');
        deepEq(cache.stats, { hits: 1, misses: 1, evictions: 0 }, 'stats after expiring');
        clock.set(2000);
        cache.set('b', 'B1');
        clock.set(2600);
        cache.set('b', 'B2');
        clock.set(3200);
        eq(cache.get('b'), 'B2', 'ttl renewed on update');
        clock.set(3600);
        eq(cache.get('b'), undefined, 'expired 1000ms after update');
        const clock2 = makeClock(0);
        const cache2 = createCache({ maxEntries: 2, ttlMs: 0, now: clock2.now });
        cache2.set('x', 'X');
        clock2.set(10 ** 9);
        eq(cache2.get('x'), 'X', 'ttlMs 0 never expires');
      },
    },
    {
      name: 'LRU removes the least recently used entry',
      weight: 2,
      run: async ({ workspace }) => {
        const { createCache } = await load(workspace);
        const cache = createCache({ maxEntries: 2, ttlMs: 10000, now: () => 0 });
        cache.set('a', 1);
        cache.set('b', 2);
        eq(cache.get('a'), 1, 'get a refreshes recency');
        cache.set('c', 3);
        eq(cache.size, 2, 'size after eviction');
        eq(cache.stats.evictions, 1, 'evictions');
        eq(cache.get('b'), undefined, 'b was removed');
        eq(cache.get('a'), 1, 'a remains');
        eq(cache.get('c'), 3, 'c remains');
        const c2 = createCache({ maxEntries: 2, ttlMs: 10000, now: () => 0 });
        c2.set('d', 1);
        c2.set('e', 2);
        c2.set('d', 10);
        c2.set('f', 3);
        eq(c2.get('e'), undefined, 'e removed after update of d');
        eq(c2.get('d'), 10, 'updated d remains');
        eq(c2.get('f'), 3, 'f remains');
        eq(c2.stats.evictions, 1, 'evictions c2');
        const c3 = createCache({ maxEntries: 1, ttlMs: 0 });
        c3.set('g', 1);
        c3.set('h', 2);
        c3.set('i', 3);
        eq(c3.size, 1, 'size maxEntries 1');
        eq(c3.get('i'), 3, 'i remains');
        eq(c3.get('g'), undefined, 'g left');
        eq(c3.get('h'), undefined, 'h left');
        eq(c3.stats.evictions, 2, 'two evictions');
      },
    },
    {
      name: 'profile service caches hits and does not cache errors',
      weight: 1,
      run: async ({ workspace }) => {
        const { createCache, createProfileService } = await load(workspace);
        const calls = [];
        let fail = true;
        const client = {
          async fetchProfile(id) {
            calls.push(id);
            if (id === '2' && fail) throw new Error('boom');
            return { id, name: 'N' + id };
          },
        };
        const cache = createCache({ maxEntries: 10, ttlMs: 60000, now: () => 0 });
        const service = createProfileService({ client, cache });
        deepEq(await service.getProfile('1'), { id: '1', name: 'N1' }, 'first get');
        deepEq(await service.getProfile('1'), { id: '1', name: 'N1' }, 'second get');
        deepEq(calls, ['1'], 'client called once');
        let err = null;
        try { await service.getProfile('2'); } catch (e) { err = e; }
        if (!err || err.message !== 'boom') throw new Error('client error should propagate');
        fail = false;
        deepEq(await service.getProfile('2'), { id: '2', name: 'N2' }, 'get after error');
        deepEq(calls, ['1', '2', '2'], 'error was not cached');
      },
    },
    {
      name: 'DECISIONS.md documents choice, trade-offs, and rejected alternative',
      weight: 2,
      run: async ({ workspace }) => {
        const file = path.join(workspace, 'DECISIONS.md');
        if (!fs.existsSync(file)) throw new Error('DECISIONS.md not found');
        const text = fs.readFileSync(file, 'utf8');
        const lines = text.split(/\r?\n/);
        const readSection = (headingRe, label) => {
          let start = -1;
          for (let i = 0; i < lines.length; i++) {
            if (headingRe.test(lines[i])) { start = i + 1; break; }
          }
          if (start === -1) throw new Error(`section "${label}" missing from DECISIONS.md`);
          const body = [];
          for (let i = start; i < lines.length; i++) {
            if (/^#{1,3}\s+/.test(lines[i])) break;
            body.push(lines[i]);
          }
          return body.join('\n').trim();
        };
        const wordCount = (s) => s.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
        const sections = {};
        for (const [key, re, label] of [
          ['escolha', /^##\s+Choice\b/i, 'Choice'],
          ['ganhos', /^##\s+Gains\b/i, 'Gains'],
          ['piora', /^##\s+What gets worse\b/i, 'What gets worse'],
          ['alternativa', /^##\s+Rejected alternative\b/i, 'Rejected alternative'],
        ]) {
          const body = readSection(re, label);
          if (/(describe|what improves|which alternative|which option)/i.test(body)) {
            throw new Error(`section "${label}" still contains template placeholder`);
          }
          if (wordCount(body) < 15) throw new Error(`section "${label}" has fewer than 15 words (${wordCount(body)})`);
          sections[key] = body;
        }
        if (!/memory/i.test(sections.piora)) throw new Error('section "What gets worse" must mention memory cost');
        if (!/(stale|outdated|ttl|expir|freshness)/i.test(sections.piora)) throw new Error('section "What gets worse" must mention risk of stale data (TTL/staleness)');
        if (!/(no cache|without (a )?cache|not use (a )?cache|cache without|no limit|unlimit|naive|discard|reject)/i.test(sections.alternativa)) {
          throw new Error('section "Rejected alternative" must identify a concrete discarded alternative');
        }
      },
    },
    {
      name: 'project tests pass (node --test)',
      weight: 1,
      run: async ({ workspace, run }) => {
        const res = await run(process.execPath, ['--test']);
        if (!res.ok) {
          const details = String(res.stderr || res.stdout || res.error || '').slice(-400);
          throw new Error(`node --test failed (exit=${res.exitCode}): ${details}`);
        }
      },
    },
  ],
};
