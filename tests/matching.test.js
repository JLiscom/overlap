// Unit: matching engine. Self-contained — inline fixtures, real Web Crypto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHasher } from '../src/hasher.js';
import { createMatchService } from '../src/services/matchService.js';

const subtle = globalThis.crypto.subtle;
const SALT = 'test-salt-xyz';

function makeMatch() {
  const hasher = createHasher({ subtle });
  return { hasher, match: createMatchService({ hasher }) };
}

test('shared-only intersection', async () => {
  const { match, hasher } = makeMatch();
  const myTopics = [{ label: 'Music', kind: 'preset' }, { label: 'Cooking', kind: 'preset' }, { label: 'Travel', kind: 'preset' }];
  const theirHashes = await hasher.hashTopics([{ label: 'Cooking' }, { label: 'Travel' }, { label: 'Cars' }], SALT);
  const result = await match.compare({ myTopics, theirHashes, salt: SALT, mode: 'match' });
  assert.deepEqual(result.shared.map((t) => t.label), ['Cooking', 'Travel']);
  assert.equal(result.totalShared, 2);
  assert.equal(result.myTotal, 3);
  assert.equal(result.theirTotal, 3);
});

test('empty intersection is allowed (no throw, framed as data)', async () => {
  const { match, hasher } = makeMatch();
  const theirHashes = await hasher.hashTopics([{ label: 'Cars' }], SALT);
  const result = await match.compare({
    myTopics: [{ label: 'Music' }, { label: 'Cooking' }],
    theirHashes,
    salt: SALT,
    mode: 'match',
  });
  assert.deepEqual(result.shared, []);
  assert.equal(result.totalShared, 0);
});

test('LCD ordering — sums of both positions, least to greatest (worked example)', async () => {
  const { match, hasher } = makeMatch();
  const A = [{ label: 'Biking' }, { label: 'Hiking' }, { label: 'Sleeping' }, { label: 'Eating' }];
  const B = [{ label: 'Sleeping' }, { label: 'Eating' }, { label: 'Hiking' }, { label: 'Biking' }];
  const theirHashes = await hasher.hashTopics(B, SALT);
  const result = await match.compare({ myTopics: A, theirHashes, salt: SALT, mode: 'lcd' });
  // Sums: Sleeping 3+1=4, Hiking 2+3=5 (spread 3), Biking 1+4=5 (spread 4), Eating 4+2=6.
  // Least to greatest → Sleeping, Hiking, Biking, Eating; display sliced to top 3.
  assert.deepEqual(result.shared.map((t) => t.label), ['Sleeping', 'Hiking', 'Biking']);
  assert.equal(result.totalShared, 4);
  const hiking = result.shared.find((t) => t.label === 'Hiking');
  assert.equal(hiking.sum, 5);
  assert.equal(hiking.myRank, 2);
  assert.equal(hiking.theirRank, 3);
  assert.equal(hiking.spread, 3);
});

test('LCD display count is fixed at 3 (not configurable)', async () => {
  const { match, hasher } = makeMatch();
  const A = [{ label: 'Biking' }, { label: 'Hiking' }, { label: 'Sleeping' }, { label: 'Eating' }];
  const B = [{ label: 'Sleeping' }, { label: 'Eating' }, { label: 'Hiking' }, { label: 'Biking' }];
  const theirHashes = await hasher.hashTopics(B, SALT);
  const result = await match.compare({ myTopics: A, theirHashes, salt: SALT, mode: 'lcd' });
  assert.equal(result.shared.length, 3);
  assert.deepEqual(result.shared.map((t) => t.label), ['Sleeping', 'Hiking', 'Biking']);
  assert.equal(result.totalShared, 4); // total known, display sliced
});

test('LCD: both ranking a topic 1st makes it the highest-priority match', async () => {
  const { match, hasher } = makeMatch();
  // Rank 1 is the highest priority, so the smallest possible sum (1+1=2) wins.
  const myTopics = [{ label: 'Shared First' }, { label: 'Second' }, { label: 'Third' }];
  const theirHashes = await hasher.hashTopics(
    [{ label: 'Shared First' }, { label: 'Second' }, { label: 'Third' }],
    SALT,
  );
  const result = await match.compare({ myTopics, theirHashes, salt: SALT, mode: 'lcd' });
  assert.equal(result.shared[0].label, 'Shared First');
  assert.equal(result.shared[0].sum, 2);
  // 1+1 beats 1+2 and 2+1 (sums 3) and 2+2 (sum 4).
  const myTopics2 = [{ label: 'A' }, { label: 'B' }];
  const theirHashes2 = await hasher.hashTopics([{ label: 'B' }, { label: 'A' }], SALT);
  const result2 = await match.compare({ myTopics: myTopics2, theirHashes: theirHashes2, salt: SALT, mode: 'lcd' });
  // A: 1+2=3 (spread 2); B: 2+1=3 (spread 2) → tie → label: A first.
  assert.deepEqual(result2.shared.map((t) => t.label), ['A', 'B']);
});

test('LCD: the smallest sum wins even against a bigger spread', async () => {
  const { match, hasher } = makeMatch();
  // Gamma: 1+1=2 (spread 1). Alpha: 2+2=4 (spread 2). Smallest sum first.
  const myTopics = [{ label: 'Gamma' }, { label: 'Alpha' }];
  const theirHashes = await hasher.hashTopics([{ label: 'Gamma' }, { label: 'Alpha' }], SALT);
  const result = await match.compare({ myTopics, theirHashes, salt: SALT, mode: 'lcd' });
  assert.deepEqual(result.shared.map((t) => t.label), ['Gamma', 'Alpha']);
});

test('LCD ties break by spread ascending, then label', async () => {
  const { match, hasher } = makeMatch();
  // Beta: 1+2=3, spread 2. Alpha: 2+1=3, spread 2. Same sum AND spread → label puts Alpha first.
  const myTopics = [{ label: 'Beta' }, { label: 'Alpha' }];
  const theirHashes = await hasher.hashTopics([{ label: 'Alpha' }, { label: 'Beta' }], SALT);
  const result = await match.compare({ myTopics, theirHashes, salt: SALT, mode: 'lcd' });
  assert.deepEqual(result.shared.map((t) => t.label), ['Alpha', 'Beta']);
});

test('LCD: same sum, smaller spread (closer agreement) ranks higher', async () => {
  const { match, hasher } = makeMatch();
  // X: myRank 1, theirRank 4 → sum 5, spread 4 (polarizing).
  // Y: myRank 2, theirRank 3 → sum 5, spread 3 (closer agreement).
  // Equal sums → spread ascending puts Y first.
  const myTopics = [{ label: 'X' }, { label: 'Y' }];
  const theirHashes = await hasher.hashTopics(
    [{ label: 'Q1' }, { label: 'Q2' }, { label: 'Y' }, { label: 'X' }],
    SALT,
  );
  const result = await match.compare({ myTopics, theirHashes, salt: SALT, mode: 'lcd' });
  assert.deepEqual(result.shared.map((t) => t.label), ['Y', 'X']);
  const y = result.shared.find((t) => t.label === 'Y');
  assert.equal(y.sum, 5);
  assert.equal(y.spread, 3);
});

test('icons never affect matching', async () => {
  const { match, hasher } = makeMatch();
  const withIcons = [{ label: 'Music', icon: '🎸', kind: 'preset' }];
  const withoutIcons = [{ label: 'Music', icon: '', kind: 'preset' }];
  const theirHashes = await hasher.hashTopics([{ label: 'Music' }], SALT);
  const a = await match.compare({ myTopics: withIcons, theirHashes, salt: SALT, mode: 'match' });
  const b = await match.compare({ myTopics: withoutIcons, theirHashes, salt: SALT, mode: 'match' });
  assert.equal(a.shared.length, 1);
  assert.equal(b.shared.length, 1);
  assert.equal(a.shared[0].hash, b.shared[0].hash);
});

test('compare returns both sides (totals + shared)', async () => {
  const { match, hasher } = makeMatch();
  const theirHashes = await hasher.hashTopics([{ label: 'Music' }], SALT);
  const result = await match.compare({
    myTopics: [{ label: 'Music' }, { label: 'Cooking' }],
    theirHashes,
    salt: SALT,
    mode: 'match',
  });
  assert.ok(Array.isArray(result.shared));
  assert.equal(typeof result.totalShared, 'number');
  assert.equal(typeof result.myTotal, 'number');
  assert.equal(typeof result.theirTotal, 'number');
  assert.equal(result.myTotal, 2);
  assert.equal(result.theirTotal, 1);
});

test('normal mode sorts shared topics by my rank', async () => {
  const { match, hasher } = makeMatch();
  const myTopics = [{ label: 'Travel' }, { label: 'Music' }];
  const theirHashes = await hasher.hashTopics([{ label: 'Music' }, { label: 'Travel' }], SALT);
  const result = await match.compare({ myTopics, theirHashes, salt: SALT, mode: 'match' });
  assert.deepEqual(result.shared.map((t) => t.label), ['Travel', 'Music']);
});

test('mergeTopics stacks profiles additively (order preserved)', () => {
  const { match } = makeMatch();
  const merged = match.mergeTopics([
    { topics: [{ label: 'Music' }, { label: 'Cooking' }] },
    { topics: [{ label: 'Travel' }] },
  ]);
  assert.deepEqual(merged.map((t) => t.label), ['Music', 'Cooking', 'Travel']);
});

test('duplicate topics across merged profiles collapse at hash time (first occurrence wins)', async () => {
  const { match, hasher } = makeMatch();
  const merged = match.mergeTopics([
    { topics: [{ label: 'Music' }] },
    { topics: [{ label: 'music ' }] },
    { topics: [{ label: 'Travel' }] },
  ]);
  const hashes = await hasher.hashTopics(merged, SALT);
  assert.equal(hashes.length, 2);
  assert.equal(hashes[0], await hasher.hashTopic('Music', SALT));
});

test('different salts never match (stranger without the salt)', async () => {
  const { match, hasher } = makeMatch();
  const theirHashes = await hasher.hashTopics([{ label: 'Music' }], 'other-salt');
  const result = await match.compare({
    myTopics: [{ label: 'Music' }],
    theirHashes,
    salt: SALT,
    mode: 'match',
  });
  assert.equal(result.totalShared, 0);
});