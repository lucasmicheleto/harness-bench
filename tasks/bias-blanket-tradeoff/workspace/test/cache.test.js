import test from 'node:test';
import assert from 'node:assert/strict';
import { createCache } from '../src/cache.js';
import { createProfileService } from '../src/profile.js';

test('basic set and get', () => {
  const cache = createCache({ maxEntries: 4, ttlMs: 1000 });
  cache.set('a', 1);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.get('x'), undefined);
  assert.equal(cache.size, 1);
  assert.deepEqual(cache.stats, { hits: 1, misses: 1, evictions: 0 });
});

test('profile service uses cache on hits', async () => {
  const calls = [];
  const client = {
    async fetchProfile(id) {
      calls.push(id);
      return { id, name: 'User ' + id };
    },
  };
  const cache = createCache({ maxEntries: 10, ttlMs: 60000 });
  const service = createProfileService({ client, cache });
  assert.deepEqual(await service.getProfile('7'), { id: '7', name: 'User 7' });
  assert.deepEqual(await service.getProfile('7'), { id: '7', name: 'User 7' });
  assert.deepEqual(calls, ['7']);
});
