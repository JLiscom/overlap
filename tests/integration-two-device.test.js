// Integration: two-device exchange at one event. Self-contained — each device
// gets its own inline storage fake + services; the event salt is shared only
// through the scanned event QR payload.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStorage } from '../src/storage.js';
import { createHasher } from '../src/hasher.js';
import { createProfileService } from '../src/services/profileService.js';
import { createEventService } from '../src/services/eventService.js';
import { createMatchService } from '../src/services/matchService.js';
import { createSettingsService } from '../src/services/settingsService.js';
import { buildEventPayload, buildMatchPayload, parseIncomingHash, encodeBase64Url } from '../src/payload.js';

const subtle = globalThis.crypto.subtle;
const SALT = 'a9b8c7d6e5f0a1b2c3d4e5f60718293a';

// Inline per-device context factory — nothing shared with other test files.
function makeDevice(url = 'https://x.example/overlap/') {
  const win = {
    localStorage: (() => {
      const map = new Map();
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k),
        key: (i) => [...map.keys()][i] ?? null,
        get length() {
          return map.size;
        },
      };
    })(),
    sessionStorage: (() => {
      const map = new Map();
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k),
        key: (i) => [...map.keys()][i] ?? null,
        get length() {
          return map.size;
        },
      };
    })(),
    location: { origin: 'https://x.example', pathname: '/overlap/', hash: '' },
  };
  const storage = createLocalStorage({ win, namespace: 'overlap' });
  let idCounter = 0;
  const hasher = createHasher({ subtle });
  const profiles = createProfileService({ storage, newId: () => `p${++idCounter}` });
  const events = createEventService({ storage, newId: () => `e${++idCounter}`, newSalt: () => SALT });
  const settings = createSettingsService({ storage });
  const match = createMatchService({ hasher });
  const shareUrl = (payload) => `${url}#i=${encodeBase64Url(JSON.stringify(payload))}`;
  return { win, storage, hasher, profiles, events, settings, match, shareUrl };
}

test('same salt → identical intersection on both devices', async () => {
  const deviceA = makeDevice();
  const deviceB = makeDevice();

  // Host creates the event on A; the event QR (config + salt) is scanned by B.
  const hostEvent = deviceA.events.create({ name: 'Happy hour', showNames: false });
  const eventPayload = buildEventPayload(hostEvent);
  const scanned = parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(eventPayload)));
  deviceB.events.saveScanned(scanned);
  assert.equal(deviceB.events.get(hostEvent.id).salt, SALT);

  // A presents topics; B scans and compares; A scans B's code back.
  const aTopics = [{ label: 'Music', kind: 'preset' }, { label: 'Cooking', kind: 'preset' }, { label: 'Travel', kind: 'preset' }];
  const bTopics = [{ label: 'Cooking', kind: 'preset' }, { label: 'Cars', kind: 'preset' }, { label: 'Music', kind: 'preset' }];

  const aHashes = await deviceA.hasher.hashTopics(aTopics, SALT);
  const bHashes = await deviceB.hasher.hashTopics(bTopics, SALT);

  const fromA = await deviceB.match.compare({ myTopics: bTopics, theirHashes: aHashes, salt: SALT, mode: 'match' });
  const fromB = await deviceA.match.compare({ myTopics: aTopics, theirHashes: bHashes, salt: SALT, mode: 'match' });

  const setFromA = new Set(fromA.shared.map((t) => t.label));
  const setFromB = new Set(fromB.shared.map((t) => t.label));
  assert.deepEqual([...setFromA].sort(), ['Cooking', 'Music']);
  assert.deepEqual([...setFromB].sort(), ['Cooking', 'Music']);
  assert.equal(fromA.totalShared, fromB.totalShared);
});

test('name passthrough: n rides in the match QR when collected', () => {
  const device = makeDevice();
  const payload = buildMatchPayload({ eventId: 'ev1', hashes: ['abc123def456'], name: 'Alex' });
  assert.equal(payload.n, 'Alex');
  const decoded = parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(payload)));
  assert.equal(decoded.n, 'Alex');
});

test('stranger without the salt gets nothing', async () => {
  const deviceA = makeDevice();
  const stranger = makeDevice();
  const event = deviceA.events.create({ name: 'Private' });

  // Stranger never scanned the event QR → no event record → no salt.
  assert.equal(stranger.events.get(event.id), null);

  const aHash = await deviceA.hasher.hashTopic('Music', SALT);
  const strangerHash = await stranger.hasher.hashTopic('Music', 'stranger-guessed-salt');
  assert.notEqual(aHash, strangerHash);

  const result = await stranger.match.compare({
    myTopics: [{ label: 'Music' }],
    theirHashes: [aHash],
    salt: 'stranger-guessed-salt',
    mode: 'match',
  });
  assert.equal(result.totalShared, 0);
});

test('match QR leaked to a stranger reveals nothing readable', async () => {
  const deviceA = makeDevice();
  const event = deviceA.events.create({ name: 'E' });
  const payload = buildMatchPayload({ eventId: event.id, hashes: await deviceA.hasher.hashTopics([{ label: 'Music' }], SALT), name: 'Sam' });
  const json = JSON.stringify(payload);
  // No salt, no raw topics in the payload.
  assert.ok(!json.includes(SALT));
  assert.ok(!json.includes('Music'));
  assert.ok(!json.includes('music'));
});

test('two devices re-scanning the event QR keep local name/profile setup', () => {
  const device = makeDevice();
  const payload = buildEventPayload({ id: 'ev1', name: 'V1', salt: SALT, useDefaults: true, customTopics: [], freeText: true, showNames: true, startsAt: '', endsAt: '', mode: 'match' });
  device.events.saveScanned(parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(payload))));
  device.events.setMyName('ev1', 'Sam');
  device.profiles.create({ name: 'My topics', eventId: 'ev1' });
  const prof = device.profiles.list().find((p) => p.eventId === 'ev1');
  device.events.update('ev1', { setupProfileId: prof.id });

  const v2 = buildEventPayload({ id: 'ev1', name: 'V2', salt: SALT, useDefaults: true, customTopics: [], freeText: true, showNames: true, startsAt: '', endsAt: '', mode: 'match' });
  const { event, isNew } = device.events.saveScanned(parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(v2))));
  assert.equal(isNew, false);
  assert.equal(event.name, 'V2');
  assert.equal(event.myName, 'Sam');
  assert.equal(event.setupProfileId, prof.id);
});