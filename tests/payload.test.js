// Unit: payload mechanics. Self-contained — inline fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeBase64Url,
  decodeBase64Url,
  buildShareUrl,
  parseIncomingHash,
  buildEventPayload,
  buildMatchPayload,
  buildTransferPayload,
  validatePayload,
} from '../src/payload.js';

const SAMPLE_EVENT = {
  id: 'ev-1',
  name: 'Höht & Møot ☕',
  mode: 'match',
  startsAt: '2026-07-01T09:00',
  endsAt: '2026-07-01T17:30',
  useDefaults: true,
  customTopics: [{ label: 'Café & Co ☕', icon: '☕' }],
  freeText: true,
  showNames: true,
  salt: 'f0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5',
};

test('event config round-trip incl. unicode', () => {
  const payload = buildEventPayload(SAMPLE_EVENT);
  const hash = '#i=' + encodeBase64Url(JSON.stringify(payload));
  const decoded = parseIncomingHash(hash);
  assert.equal(decoded.k, 'event');
  assert.equal(decoded.id, 'ev-1');
  assert.equal(decoded.name, 'Höht & Møot ☕');
  assert.equal(decoded.customTopics[0].label, 'Café & Co ☕');
  assert.equal(decoded.customTopics[0].icon, '☕');
  assert.equal(decoded.salt, SAMPLE_EVENT.salt);
  assert.equal(decoded.startsAt, '2026-07-01T09:00');
  assert.equal(decoded.endsAt, '2026-07-01T17:30');
});

test('event decode fills defaults (normalization)', () => {
  const sparse = { k: 'event', id: 'x', salt: 's' };
  const decoded = validatePayload(sparse);
  assert.equal(decoded.mode, 'match');
  assert.equal(decoded.useDefaults, true);
  assert.equal(decoded.freeText, true);
  assert.equal(decoded.showNames, false);
  assert.deepEqual(decoded.customTopics, []);
  assert.equal(decoded.startsAt, '');
  assert.equal(decoded.endsAt, '');
  assert.equal(decoded.name, '');
});

test('event payload requires id and salt', () => {
  assert.equal(validatePayload({ k: 'event', salt: 's' }), null);
  assert.equal(validatePayload({ k: 'event', id: 'x' }), null);
});

test('match payload with name and without name', () => {
  const withName = buildMatchPayload({ eventId: 'ev-1', hashes: ['abc123'], name: 'Alex' });
  assert.equal(withName.k, 'match');
  assert.equal(withName.e, 'ev-1');
  assert.deepEqual(withName.t, ['abc123']);
  assert.equal(withName.n, 'Alex');

  const withoutName = buildMatchPayload({ eventId: 'ev-1', hashes: ['abc123'] });
  assert.ok(!('n' in withoutName));
});

test('match payload NEVER contains the salt', () => {
  const payload = buildMatchPayload({ eventId: 'ev-1', hashes: ['a'.repeat(16)], name: 'Sam' });
  assert.ok(!('salt' in payload));
  const keys = Object.keys(payload).sort();
  assert.deepEqual(keys, ['e', 'k', 'n', 't']);
  const roundTripped = validatePayload(payload);
  assert.ok(!('salt' in roundTripped));
});

test('match payload validation rejects malformed t', () => {
  assert.equal(validatePayload({ k: 'match', e: 'ev', t: 'not-an-array' }), null);
  assert.equal(validatePayload({ k: 'match', e: 'ev', t: [123] }), null);
  assert.equal(validatePayload({ k: 'match', t: ['abc'] }), null);
});

test('transfer payload round-trip', () => {
  const payload = buildTransferPayload({
    profiles: [{ id: 'p1', name: 'Mine', topics: [{ label: 'Secret Thing', icon: '🤫', kind: 'custom' }] }],
    settings: { lcdCount: 4, theme: 'dark' },
  });
  const decoded = parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(payload)));
  assert.equal(decoded.k, 'transfer');
  assert.equal(decoded.profiles[0].topics[0].label, 'Secret Thing');
  assert.equal(decoded.settings.lcdCount, 4);
});

test('transfer payload tolerates missing fields on decode', () => {
  const decoded = validatePayload({ k: 'transfer' });
  assert.deepEqual(decoded.profiles, []);
  assert.deepEqual(decoded.settings, {});
});

test('share URL puts the payload in the fragment', () => {
  const url = buildShareUrl('https://user.github.io/overlap/', buildMatchPayload({ eventId: 'e', hashes: ['ab'] }));
  assert.ok(url.startsWith('https://user.github.io/overlap/#i='));
  const fragment = url.split('#i=')[1];
  assert.ok(fragment.length > 0);
  const decoded = JSON.parse(decodeBase64Url(fragment));
  assert.equal(decoded.k, 'match');
});

test('base64url is safe: no +, / or = padding across varied inputs', () => {
  for (let i = 0; i < 200; i++) {
    const bytes = [(i * 7) % 256, (i * 13) % 256, (i * 29) % 256, (i * 53) % 256];
    const str = String.fromCharCode(...bytes);
    const encoded = encodeBase64Url(str);
    assert.ok(!encoded.includes('+'), `found + in ${encoded}`);
    assert.ok(!encoded.includes('/'), `found / in ${encoded}`);
    assert.ok(!encoded.includes('='), `found = in ${encoded}`);
    assert.match(encoded, /^[A-Za-z0-9_-]*$/);
  }
});

test('base64url round-trips unicode', () => {
  const original = 'Ünicode ☕ 🎉 — éàü';
  assert.equal(decodeBase64Url(encodeBase64Url(original)), original);
});

test('garbage rejection: never throws, always null', () => {
  assert.equal(parseIncomingHash('#i=###not-base64###'), null);
  assert.equal(parseIncomingHash('#i=' + encodeBase64Url('this is not json')), null);
  assert.equal(parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify({ k: 'unknown-kind' }))), null);
  assert.equal(parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify([1, 2, 3]))), null);
  assert.equal(parseIncomingHash('#garbage'), null);
  assert.equal(parseIncomingHash(''), null);
  assert.equal(parseIncomingHash(null), null);
  assert.equal(parseIncomingHash('#/settings'), null);
});