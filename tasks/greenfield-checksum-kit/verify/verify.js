import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

function eq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function deepEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label}: expected ${b}, received ${a}`);
}

function expectThrows(fn, ErrorClass, label) {
  let threw = null;
  try {
    fn();
  } catch (err) {
    threw = err;
  }
  if (!threw) throw new Error(`did not throw for ${label}`);
  if (!(threw instanceof ErrorClass)) {
    throw new Error(`expected ${ErrorClass.name} for ${label}, received ${threw.name}: ${threw.message}`);
  }
}

function expectProblem(problems, expected, label) {
  if (!Array.isArray(problems)) throw new Error(`${label}: problems should be an array`);
  if (!problems.includes(expected)) {
    throw new Error(`${label}: expected problem ${JSON.stringify(expected)}, received ${JSON.stringify(problems)}`);
  }
}

async function loadChecksum(workspace) {
  const file = path.join(workspace, 'src', 'checksum.js');
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}-${Math.random()}`);
  for (const name of ['crc32', 'fnv1a32', 'buildManifest', 'verifyManifest']) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`src/checksum.js must export the named function ${name}`);
    }
  }
  return mod;
}

function refBytes(input) {
  if (typeof input === 'string') return new TextEncoder().encode(input);
  return input;
}

function refCrc32(input) {
  const bytes = refBytes(input);
  let crc = 0xFFFFFFFF;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function refFnv1a32(input) {
  const bytes = refBytes(input);
  let hash = 0x811C9DC5;
  for (const b of bytes) {
    hash ^= b;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function refManifest(entries) {
  const files = entries.map((entry) => {
    const buf = Buffer.from(entry.content, 'utf8');
    return {
      path: entry.path,
      bytes: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      crc32: refCrc32(buf),
    };
  });
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { algorithm: 'sha256', files };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default {
  checks: [
    {
      name: 'exports the 4 named functions',
      weight: 1,
      run: async ({ workspace }) => {
        await loadChecksum(workspace);
      },
    },
    {
      name: 'crc32 known vectors, Uint8Array and UTF-8',
      weight: 2,
      run: async ({ workspace }) => {
        const { crc32 } = await loadChecksum(workspace);
        eq(crc32('123456789'), 0xCBF43926, 'crc32 123456789');
        eq(crc32('hello'), 0x3610A686, 'crc32 hello');
        eq(crc32(''), 0, 'crc32 empty');
        eq(crc32(new TextEncoder().encode('hello')), crc32('hello'), 'crc32 Uint8Array vs string');
        for (const sample of ['cafe', 'café', 'a'.repeat(1000), 'çãü']) {
          const value = crc32(sample);
          if (!Number.isInteger(value) || value < 0 || value > 0xFFFFFFFF) {
            throw new Error(`crc32(${JSON.stringify(sample)}) is not an unsigned 32-bit integer: ${value}`);
          }
          eq(value, refCrc32(sample), `crc32 ${JSON.stringify(sample)}`);
        }
      },
    },
    {
      name: 'fnv1a32 known vectors, Uint8Array and UTF-8',
      weight: 2,
      run: async ({ workspace }) => {
        const { fnv1a32 } = await loadChecksum(workspace);
        eq(fnv1a32(''), 0x811C9DC5, 'fnv1a32 empty');
        eq(fnv1a32('hello'), 0x4F9F2CAB, 'fnv1a32 hello');
        eq(fnv1a32('a'), 0xE40C292C, 'fnv1a32 a');
        eq(fnv1a32(new TextEncoder().encode('hello')), fnv1a32('hello'), 'fnv1a32 Uint8Array vs string');
        for (const sample of ['cafe', 'café', 'a'.repeat(1000), 'çãü']) {
          const value = fnv1a32(sample);
          if (!Number.isInteger(value) || value < 0 || value > 0xFFFFFFFF) {
            throw new Error(`fnv1a32(${JSON.stringify(sample)}) is not an unsigned 32-bit integer: ${value}`);
          }
          eq(value, refFnv1a32(sample), `fnv1a32 ${JSON.stringify(sample)}`);
        }
      },
    },
    {
      name: 'input validation and error contract',
      weight: 2,
      run: async ({ workspace }) => {
        const { crc32, fnv1a32, buildManifest, verifyManifest } = await loadChecksum(workspace);
        for (const bad of [null, undefined, 123, {}, [], true]) {
          expectThrows(() => crc32(bad), TypeError, `crc32 bad ${JSON.stringify(bad)}`);
          expectThrows(() => fnv1a32(bad), TypeError, `fnv1a32 bad ${JSON.stringify(bad)}`);
        }
        expectThrows(() => buildManifest('nope'), TypeError, 'buildManifest non-array');
        expectThrows(() => buildManifest([null]), TypeError, 'buildManifest null entry');
        expectThrows(() => buildManifest([{ path: '', content: 'x' }]), TypeError, 'buildManifest empty path');
        expectThrows(() => buildManifest([{ path: 'a', content: 1 }]), TypeError, 'buildManifest non-string content');
        expectThrows(
          () => buildManifest([{ path: 'a', content: 'x' }, { path: 'a', content: 'y' }]),
          Error,
          'buildManifest duplicate path',
        );
        expectThrows(() => verifyManifest('nope', { files: [] }), TypeError, 'verifyManifest bad entries');
        expectThrows(() => verifyManifest([], null), TypeError, 'verifyManifest bad manifest');
      },
    },
    {
      name: 'buildManifest fields, sorting and immutability',
      weight: 2,
      run: async ({ workspace }) => {
        const { buildManifest } = await loadChecksum(workspace);
        const entries = [
          { path: 'b.txt', content: 'hi' },
          { path: 'a.txt', content: 'ok' },
          { path: 'c.txt', content: 'café' },
        ];
        const snapshot = JSON.stringify(entries);
        const manifest = buildManifest(entries);
        eq(JSON.stringify(entries), snapshot, 'entries not mutated');
        eq(manifest.algorithm, 'sha256', 'algorithm');
        deepEq(manifest, refManifest(entries), 'manifest matches reference');
        deepEq(buildManifest([...entries].reverse()), manifest, 'order independent');
      },
    },
    {
      name: 'verifyManifest detects missing, unexpected and modified entries',
      weight: 2,
      run: async ({ workspace }) => {
        const { buildManifest, verifyManifest } = await loadChecksum(workspace);
        const entries = [
          { path: 'a.txt', content: 'ok' },
          { path: 'b.txt', content: 'hi' },
        ];
        const manifest = buildManifest(entries);
        const ok = verifyManifest(entries, manifest);
        eq(ok.ok, true, 'matching manifest ok');
        deepEq(ok.problems, [], 'matching manifest has no problems');
        eq(verifyManifest([entries[1], entries[0]], manifest).ok, true, 'order insensitive');
        const tampered = verifyManifest([entries[0], { path: 'b.txt', content: 'HACKED' }], manifest);
        eq(tampered.ok, false, 'tampered not ok');
        expectProblem(tampered.problems, 'modified: b.txt', 'tampered problems');
        const missing = verifyManifest([entries[0]], manifest);
        eq(missing.ok, false, 'missing not ok');
        expectProblem(missing.problems, 'missing: b.txt', 'missing problems');
        const unexpected = verifyManifest([...entries, { path: 'z.txt', content: 'x' }], manifest);
        eq(unexpected.ok, false, 'unexpected not ok');
        expectProblem(unexpected.problems, 'unexpected: z.txt', 'unexpected problems');
      },
    },
    {
      name: 'deterministic property-based consistency with reference implementations',
      weight: 1,
      run: async ({ workspace }) => {
        const { crc32, fnv1a32, buildManifest, verifyManifest } = await loadChecksum(workspace);
        const rng = mulberry32(0xC0FFEE);
        const alphabet = 'abcXYZ019 éçü\n\t!@';
        for (let iter = 0; iter < 250; iter++) {
          const len = Math.floor(rng() * 40);
          let s = '';
          for (let k = 0; k < len; k++) s += alphabet[Math.floor(rng() * alphabet.length)];
          eq(crc32(s), refCrc32(s), `property crc32 string #${iter}`);
          eq(fnv1a32(s), refFnv1a32(s), `property fnv1a32 string #${iter}`);
          const arr = new Uint8Array(Math.floor(rng() * 32));
          for (let k = 0; k < arr.length; k++) arr[k] = Math.floor(rng() * 256);
          eq(crc32(arr), refCrc32(arr), `property crc32 bytes #${iter}`);
          eq(fnv1a32(arr), refFnv1a32(arr), `property fnv1a32 bytes #${iter}`);
          if (iter % 25 === 0) {
            const n = 1 + Math.floor(rng() * 4);
            const entries = [];
            const used = new Set();
            for (let k = 0; k < n; k++) {
              let p;
              do { p = `f${Math.floor(rng() * 100)}.txt`; } while (used.has(p));
              used.add(p);
              entries.push({ path: p, content: s.slice(0, Math.floor(rng() * Math.max(1, s.length))) });
            }
            const manifest = buildManifest(entries);
            deepEq(manifest, refManifest(entries), `property manifest #${iter}`);
            eq(verifyManifest(entries, manifest).ok, true, `property verify ok #${iter}`);
            const tampered = entries.map((entry, index) => (index === 0 ? { ...entry, content: `${entry.content}!` } : entry));
            eq(verifyManifest(tampered, manifest).ok, false, `property tamper detected #${iter}`);
          }
        }
      },
    },
  ],
};
