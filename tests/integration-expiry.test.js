// Integration: expired-event purge semantics across two devices.
// Self-contained — inline storage fakes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStorage } from '../src/storage.js';
import { createHasher } from '../src/hasher.js';
import { createEventService } from '../src/services/eventService.js';
import { createProfileService } from '../src/services/profileService.js';
import { createMatchService } from '../src/services/matchService.js';
import { buildEventPayload, buildMatchPayload, parseIncomingHash, encodeBase64Url } from '../src/payload.js';

const subtle = globalThis.crypto.subtle;
const SALT = 'ffffffffffffffffffffffffffffffff';

function makeDevice() {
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
  };
  const storage = createLocalStorage({ win, namespace: 'overlap' });
  let counter = 0;
  const hasher = createHasher({ subtle });
  return {
    storage,
    hasher,
    profiles: createProfileService({ storage, newId: () => `p${++counter}` }),
    events: createEventService({ storage, newId: () => `e${++counter}`, newSalt: () => SALT }),
    match: createMatchService({ hasher }),
  };
}

test('when the window passes, both devices purge the event, salt and linked profiles', () => {
  const deviceA = makeDevice();
  const deviceB = makeDevice();

  // Host creates a time-boxed event; both devices end up with it via the QR.
  const hostEvent = deviceA.events.create({
    name: 'Conference talk',
    startsAt: '2026-06-15T09:00',
    endsAt: '2026-06-15T18:00',
  });
  // datetime-local strings have no Z; compare against a local clock.
  const localNow = new Date(2026, 5, 15, 19, 0, 0);
  deviceB.events.saveScanned(parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(buildEventPayload(hostEvent)))));

  // Both devices also hold an event-linked profile.
  deviceA.profiles.create({ name: 'Talk topics', eventId: hostEvent.id, topics: [] });
  deviceB.profiles.create({ name: 'Talk topics', eventId: hostEvent.id, topics: [] });

  assert.ok(deviceA.events.get(hostEvent.id));
  assert.ok(deviceB.events.get(hostEvent.id));

  const removedA = deviceA.events.purgeExpired(localNow);
  const removedB = deviceB.events.purgeExpired(localNow);
  assert.deepEqual(removedA, [hostEvent.id]);
  assert.deepEqual(removedB, [hostEvent.id]);

  // Event + salt gone from both devices.
  assert.equal(deviceA.events.get(hostEvent.id), null);
  assert.equal(deviceB.events.get(hostEvent.id), null);
  assert.ok(!JSON.stringify(deviceA.storage.get('events')).includes(SALT));
  assert.ok(!JSON.stringify(deviceB.storage.get('events')).includes(SALT));

  // Linked profiles purged too.
  assert.ok(!deviceA.profiles.list().some((p) => p.eventId === hostEvent.id));
  assert.ok(!deviceB.profiles.list().some((p) => p.eventId === hostEvent.id));
});

test('scanning an old match code after purge → no event → locked (nothing to compare)', () => {
  const device = makeDevice();
  const localNow = new Date(2026, 5, 15, 19, 0, 0);
  const event = device.events.create({ name: 'Old', startsAt: '', endsAt: '2026-06-15T18:00' });
  device.events.purgeExpired(localNow);

  // The old match QR still references the event id, but the device has no record.
  const oldCode = buildMatchPayload({ eventId: event.id, hashes: ['0123456789abcdef'] });
  const decoded = parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(oldCode)));
  assert.ok(decoded); // the code itself is still parseable…
  assert.equal(device.events.get(decoded.e), null); // …but the event is gone → locked screen semantics
});

test('a device that never attended cannot compare even before purge', async () => {
  const host = makeDevice();
  const stranger = makeDevice();
  const event = host.events.create({ name: 'Ongoing', startsAt: '', endsAt: '' });
  const hashes = await host.hasher.hashTopics([{ label: 'Music' }], SALT);
  const code = buildMatchPayload({ eventId: event.id, hashes });

  assert.equal(stranger.events.get(event.id), null); // no salt → locked screen, no comparison possible
  const decoded = parseIncomingHash('#i=' + encodeBase64Url(JSON.stringify(code)));
  assert.equal(stranger.events.get(decoded.e), null);
});