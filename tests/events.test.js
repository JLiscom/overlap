// Unit: event service. Self-contained — inline storage fake and fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEventService } from '../src/services/eventService.js';

// Inline in-memory storage fake (not shared with other test files).
function makeStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get(key, fallback = null) {
      return store.has(key) ? JSON.parse(store.get(key)) : fallback;
    },
    set(key, value) {
      store.set(key, JSON.stringify(value));
    },
    remove(key) {
      store.delete(key);
    },
    getSession(key, fallback = null) {
      return this.get(key, fallback);
    },
    setSession(key, value) {
      this.set(key, value);
    },
    removeSession(key) {
      this.remove(key);
    },
    _raw: store,
  };
}

function makeService(overrides = {}) {
  let idCounter = 0;
  let saltCounter = 0;
  const storage = overrides.storage || makeStorage();
  const service = createEventService({
    storage,
    newId: overrides.newId || (() => `ev-${++idCounter}`),
    newSalt: overrides.newSalt || (() => `salt-${(++saltCounter).toString(16).padStart(4, '0')}`),
    now: overrides.now || (() => new Date('2026-06-15T12:00:00Z')),
  });
  return { service, storage };
}

test('create: applies defaults', () => {
  const { service } = makeService();
  const event = service.create({ name: 'Happy hour' });
  assert.equal(event.name, 'Happy hour');
  assert.equal(event.mode, 'match');
  assert.equal(event.startsAt, '');
  assert.equal(event.endsAt, '');
  assert.equal(event.useDefaults, true);
  assert.deepEqual(event.customTopics, []);
  assert.equal(event.freeText, true);
  assert.equal(event.showNames, false);
  assert.equal(event.myName, '');
  assert.equal(event.setupProfileId, null);
  assert.match(event.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/); // ISO 8601
});

test('create: unique salts across events', () => {
  const { service } = makeService();
  const a = service.create({ name: 'A' });
  const b = service.create({ name: 'B' });
  assert.notEqual(a.salt, b.salt);
});

test('create: injected salt is used verbatim', () => {
  const { service } = makeService({ newSalt: () => 'fixed-salt-123' });
  const event = service.create({ name: 'X' });
  assert.equal(event.salt, 'fixed-salt-123');
});

test('create: lcd mode and custom topics normalize', () => {
  const { service } = makeService();
  const event = service.create({
    name: 'LCD night',
    mode: 'lcd',
    customTopics: [{ label: 'Topic A', icon: '🅰️' }, { label: '', icon: '' }, null],
  });
  assert.equal(event.mode, 'lcd');
  assert.equal(event.customTopics.length, 1);
  assert.equal(event.customTopics[0].label, 'Topic A');
});

test('update: patches fields, leaves salt/id untouched', () => {
  const { service } = makeService();
  const event = service.create({ name: 'Old' });
  const updated = service.update(event.id, { name: 'New', showNames: true, mode: 'lcd' });
  assert.equal(updated.name, 'New');
  assert.equal(updated.showNames, true);
  assert.equal(updated.mode, 'lcd');
  assert.equal(updated.salt, event.salt);
  assert.equal(updated.id, event.id);
});

test('update: unknown id returns null', () => {
  const { service } = makeService();
  assert.equal(service.update('nope', { name: 'x' }), null);
});

test('remove: deletes the event', () => {
  const { service } = makeService();
  const event = service.create({ name: 'Gone' });
  assert.equal(service.remove(event.id), true);
  assert.equal(service.get(event.id), null);
  assert.equal(service.remove(event.id), false);
});

test('remove: also purges profiles linked to the event (salt + linked data gone)', () => {
  const storage = makeStorage({
    profiles: JSON.stringify([
      { id: 'p-default', isDefault: true, eventId: null, topics: [] },
      { id: 'p-linked', eventId: 'ev-1', topics: [] },
      { id: 'p-other', eventId: 'ev-2', topics: [] },
    ]),
  });
  const { service } = makeService({ storage, newId: () => 'ev-1' });
  const event = service.create({ name: 'X' });
  assert.equal(event.id, 'ev-1');
  assert.equal(service.remove('ev-1'), true);
  const ids = storage.get('profiles').map((p) => p.id);
  assert.deepEqual(ids, ['p-default', 'p-other']);
});

test('saveScanned: stores the scanned config + salt', () => {
  const { service } = makeService();
  const payload = {
    id: 'scanned-1',
    name: 'Conference mixer',
    mode: 'match',
    startsAt: '2026-07-01T09:00',
    endsAt: '2026-07-01T17:00',
    useDefaults: false,
    customTopics: [{ label: 'AI Ethics', icon: '🤖' }],
    freeText: false,
    showNames: true,
    salt: 'scanned-salt-abc',
  };
  const { event, isNew } = service.saveScanned(payload);
  assert.equal(isNew, true);
  assert.equal(event.id, 'scanned-1');
  assert.equal(event.name, 'Conference mixer');
  assert.equal(event.useDefaults, false);
  assert.equal(event.freeText, false);
  assert.equal(event.showNames, true);
  assert.equal(event.salt, 'scanned-salt-abc');
  assert.equal(event.customTopics.length, 1);
  assert.equal(service.get('scanned-1').salt, 'scanned-salt-abc');
});

test('saveScanned: re-scan preserves myName and setupProfileId, adopts fresh config', () => {
  const { service } = makeService();
  service.saveScanned({ id: 'ev', name: 'V1', salt: 's1', useDefaults: true, customTopics: [], freeText: true, showNames: false, startsAt: '', endsAt: '', mode: 'match' });
  service.setMyName('ev', 'Alice');
  service.update('ev', { setupProfileId: 'prof-9' });
  const { event, isNew } = service.saveScanned({
    id: 'ev', name: 'V2', salt: 's2', useDefaults: true, customTopics: [], freeText: true, showNames: false, startsAt: '', endsAt: '', mode: 'match',
  });
  assert.equal(isNew, false);
  assert.equal(event.myName, 'Alice'); // preserved
  assert.equal(event.setupProfileId, 'prof-9'); // preserved
  assert.equal(event.name, 'V2'); // fresh config adopted
  assert.equal(event.salt, 's2');
});

test('purgeExpired: removes ended events (and their salt), keeps open/future/unparseable', () => {
  const storage = makeStorage();
  const { service } = makeService({ storage, now: () => new Date('2026-06-15T12:00:00Z') });
  const ended = service.create({ name: 'Ended', startsAt: '2026-06-15T09:00', endsAt: '2026-06-15T11:00' });
  const open = service.create({ name: 'Open' });
  const future = service.create({ name: 'Future', startsAt: '2026-06-16T09:00', endsAt: '' });
  const garbage = service.create({ name: 'Garbage', startsAt: 'nope', endsAt: 'nada' });

  const removed = service.purgeExpired(new Date('2026-06-15T12:00:00Z'));
  assert.deepEqual(removed, [ended.id]);
  assert.equal(service.get(ended.id), null); // salt gone with the event
  assert.ok(service.get(open.id));
  assert.ok(service.get(future.id));
  assert.ok(service.get(garbage.id)); // unparseable window kept
});

test('purgeExpired: also removes profiles linked to expired events', () => {
  const storage = makeStorage({
    profiles: JSON.stringify([
      { id: 'p-default', isDefault: true, eventId: null, topics: [] },
      { id: 'p-linked', eventId: 'ev-x', topics: [] },
      { id: 'p-other', eventId: 'ev-y', topics: [] },
    ]),
  });
  const { service } = makeService({
    storage,
    now: () => new Date('2026-06-15T12:00:00Z'),
    newId: () => 'ev-x',
  });
  service.create({ name: 'Expired', startsAt: '', endsAt: '2026-06-15T11:00' });

  service.purgeExpired(new Date('2026-06-15T12:00:00Z'));
  const profiles = storage.get('profiles');
  const ids = profiles.map((p) => p.id);
  assert.ok(ids.includes('p-default'));
  assert.ok(!ids.includes('p-linked')); // purged with the expired event
  assert.ok(ids.includes('p-other')); // other event's profile kept
});

test('purgeExpired: no-op when nothing expired', () => {
  const { service } = makeService({ now: () => new Date('2026-06-15T12:00:00Z') });
  service.create({ name: 'Open' });
  assert.deepEqual(service.purgeExpired(new Date('2026-06-15T12:00:00Z')), []);
});