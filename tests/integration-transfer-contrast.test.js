// Integration: transfer plaintext vs match-hash contrast. Self-contained —
// inline fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHasher } from '../src/hasher.js';
import { createTransferService } from '../src/services/transferService.js';
import { buildTransferPayload, buildMatchPayload, encodeBase64Url, parseIncomingHash } from '../src/payload.js';

function makeStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get(key, fallback = null) {
      if (!store.has(key)) return fallback;
      try {
        return JSON.parse(store.get(key));
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      store.set(key, JSON.stringify(value));
    },
    remove(key) {
      store.delete(key);
    },
  };
}

test('transfer payload carries plaintext topics by design', () => {
  const storage = makeStorage({
    profiles: JSON.stringify([
      { id: 'p1', name: 'Mine', topics: [{ label: 'Secret Diagnosis', icon: '🩺', kind: 'custom' }] },
    ]),
    settings: JSON.stringify({ lcdCount: 3, theme: 'auto' }),
  });
  const transfer = createTransferService({ storage });
  const payload = buildTransferPayload(transfer.exportData());
  const json = JSON.stringify(payload);
  // Plaintext: the raw topic is visible in the payload — that is the point.
  assert.ok(json.includes('Secret Diagnosis'));
  assert.ok(json.includes('Mine'));
  assert.ok(json.includes('"lcdCount":3'));
});

test('match payload carries only truncated hashes — no plaintext, no salt', async () => {
  const hasher = createHasher({ subtle: globalThis.crypto.subtle });
  const salt = 'deadbeefdeadbeefdeadbeefdeadbeef';
  const topics = [{ label: 'Secret Diagnosis', kind: 'custom' }, { label: 'Music', kind: 'preset' }];
  const hashes = await hasher.hashTopics(topics, salt);
  const payload = buildMatchPayload({ eventId: 'ev1', hashes, name: 'Sam' });
  const json = JSON.stringify(payload);

  assert.ok(!json.includes('Secret Diagnosis'));
  assert.ok(!json.includes('Music'));
  assert.ok(!json.includes(salt));
  assert.ok(!('salt' in payload));
  for (const h of payload.t) {
    assert.match(h, /^[0-9a-f]{16}$/);
  }
  assert.equal(payload.n, 'Sam'); // names are plaintext by design (meant to be seen)
});

test('the contrast, side by side: same data, two payloads', async () => {
  const hasher = createHasher({ subtle: globalThis.crypto.subtle });
  const salt = '0123456789abcdef0123456789abcdef';
  const profile = { id: 'p', name: 'Persona', topics: [{ label: 'Wine', icon: '🍷', kind: 'preset' }] };

  const transferJson = JSON.stringify(buildTransferPayload({ profiles: [profile], settings: { lcdCount: 3 } }));
  const matchJson = JSON.stringify(buildMatchPayload({
    eventId: 'e',
    hashes: await hasher.hashTopics(profile.topics, salt),
  }));

  assert.ok(transferJson.includes('Wine')); // transfer: plaintext
  assert.ok(!matchJson.includes('Wine')); // match: hashed only
  assert.ok(!matchJson.includes(salt));
  assert.ok(transferJson.length > matchJson.length);
});

test('transfer round-trips through a URL fragment intact', () => {
  const storage = makeStorage({
    profiles: JSON.stringify([{ id: 'p1', topics: [{ label: 'Café ☕', kind: 'custom' }] }]),
    settings: JSON.stringify({ lcdCount: 6, theme: 'dark' }),
  });
  const transfer = createTransferService({ storage });
  const url = `https://x.example/overlap/#i=${encodeBase64Url(JSON.stringify(buildTransferPayload(transfer.exportData())))}`;
  const decoded = parseIncomingHash('#i=' + url.split('#i=')[1]);
  assert.equal(decoded.k, 'transfer');
  assert.equal(decoded.profiles[0].topics[0].label, 'Café ☕');
  assert.equal(decoded.settings.lcdCount, 6);
});