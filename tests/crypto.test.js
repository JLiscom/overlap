// Unit: hashing + salt. Self-contained — inline fakes and vectors only,
// no shared helpers (each test file stands alone).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createHasher, createSalt } from '../src/hasher.js';

const subtle = globalThis.crypto.subtle;

test('known SHA-256 vector: empty input truncated to 16 hex', async () => {
  // sha256("") = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
  const hasher = createHasher({ subtle });
  assert.equal(await hasher.hashTopic('', ''), 'e3b0c44298fc1c14');
});

test('hash matches independent Node crypto over normalized+salt', async () => {
  // 'abc' normalizes to 'ABC' — cross-checked against node:crypto directly.
  const hasher = createHasher({ subtle });
  const expected = createHash('sha256').update('ABC' + 'salt123').digest('hex').slice(0, 16);
  assert.equal(await hasher.hashTopic('abc', 'salt123'), expected);
  const expectedNoSalt = createHash('sha256').update('ABC').digest('hex').slice(0, 16);
  assert.equal(await hasher.hashTopic('abc', ''), expectedNoSalt);
});

test('hash is 16 lowercase hex chars', async () => {
  const hasher = createHasher({ subtle });
  const h = await hasher.hashTopic('anything', 's');
  assert.match(h, /^[0-9a-f]{16}$/);
});

test('injected clock does not change hashes (hashing is time-independent)', async () => {
  const h1 = createHasher({ subtle, today: () => new Date('2020-01-01T00:00:00Z') });
  const h2 = createHasher({ subtle, today: () => new Date('2032-06-15T12:00:00Z') });
  assert.equal(await h1.hashTopic('Music', 's'), await h2.hashTopic('Music', 's'));
});

test('dedupe: same normalized topic collapses to one hash, order preserved', async () => {
  const hasher = createHasher({ subtle });
  const hashes = await hasher.hashTopics(
    [{ label: 'Music' }, { label: ' music ' }, { label: 'COOKING' }, { label: 'Music' }],
    's',
  );
  assert.equal(hashes.length, 2);
  assert.equal(hashes[0], await hasher.hashTopic('Music', 's'));
  assert.equal(hashes[1], await hasher.hashTopic('Cooking', 's'));
});

test('empty labels are skipped', async () => {
  const hasher = createHasher({ subtle });
  const hashes = await hasher.hashTopics([{ label: '' }, { label: '  ' }, null], 's');
  assert.deepEqual(hashes, []);
});

test('changing the salt changes the hash', async () => {
  const hasher = createHasher({ subtle });
  const a = await hasher.hashTopic('Music', 'salt-a');
  const b = await hasher.hashTopic('Music', 'salt-b');
  assert.notEqual(a, b);
});

test('salt format: 32 lowercase hex chars (128-bit)', () => {
  const salt = createSalt({ getRandomValues: (arr) => globalThis.crypto.getRandomValues(arr) });
  assert.match(salt, /^[0-9a-f]{32}$/);
});

test('salt is injected (deterministic fake)', () => {
  const salt = createSalt({ getRandomValues: (arr) => { arr.fill(0xab); return arr; } });
  assert.equal(salt, 'ab'.repeat(16));
});

test('two salts from real randomness differ', () => {
  const a = createSalt({ getRandomValues: (arr) => globalThis.crypto.getRandomValues(arr) });
  const b = createSalt({ getRandomValues: (arr) => globalThis.crypto.getRandomValues(arr) });
  assert.notEqual(a, b);
});