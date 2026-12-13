// Unit: profile service. Self-contained — inline storage fake and fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfileService } from '../src/services/profileService.js';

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
  };
}

function makeService(overrides = {}) {
  let counter = 0;
  const storage = overrides.storage || makeStorage();
  const service = createProfileService({
    storage,
    newId: overrides.newId || (() => `p-${++counter}`),
    now: overrides.now || (() => new Date('2026-06-15T12:00:00Z')),
  });
  return { service, storage };
}

test('create: stores name, topics, eventId, isDefault, createdAt (ISO 8601)', () => {
  const { service } = makeService();
  const profile = service.create({ name: 'New people', topics: ['Music', { label: 'Pets', icon: '🐕', kind: 'preset' }], eventId: null });
  assert.equal(profile.name, 'New people');
  assert.equal(profile.isDefault, false);
  assert.equal(profile.eventId, null);
  assert.match(profile.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(profile.topics.length, 2);
});

test('create: string topics infer kind from the catalog', () => {
  const { service } = makeService();
  const profile = service.create({ topics: ['Music', 'Underwater basket weaving'] });
  assert.equal(profile.topics[0].kind, 'preset');
  assert.equal(profile.topics[0].icon, '🎵');
  assert.equal(profile.topics[1].kind, 'custom');
  assert.equal(profile.topics[1].icon, '');
});

test('describe: count, resolved icons, sensitive flag', () => {
  const { service } = makeService();
  const profile = service.create({
    name: 'Romance',
    topics: [{ label: 'Date?', kind: 'preset' }, { label: 'Music', icon: '🎸', kind: 'preset' }],
  });
  const described = service.describe(profile);
  assert.equal(described.count, 2);
  assert.equal(described.hasSensitive, true);
  assert.equal(described.topics[0].icon, '💘'); // catalog icon
  assert.equal(described.topics[1].icon, '🎸'); // user emoji override
});

test('emoji passthrough: user-provided emoji survives create/describe', () => {
  const { service } = makeService();
  const profile = service.create({ topics: [{ label: 'Pets', icon: '🐕', kind: 'preset' }] });
  assert.equal(profile.topics[0].icon, '🐕');
  assert.equal(service.describe(profile).topics[0].icon, '🐕');
});

test('addTopic: dedupes by normalized label', () => {
  const { service } = makeService();
  const profile = service.create({ topics: [] });
  service.addTopic(profile.id, { label: 'Music', kind: 'preset' });
  service.addTopic(profile.id, { label: ' music ' });
  service.addTopic(profile.id, { label: 'MUS\u200BIC', kind: 'preset' });
  const after = service.get(profile.id);
  assert.equal(after.topics.length, 1);
  assert.equal(after.topics[0].label, 'Music');
});

test('addTopic: empty labels are ignored', () => {
  const { service } = makeService();
  const profile = service.create({ topics: [] });
  service.addTopic(profile.id, { label: '   ' });
  assert.equal(service.get(profile.id).topics.length, 0);
});

test('moveTopic: raise/lower priority with clamping', () => {
  const { service } = makeService();
  const profile = service.create({ topics: ['Music', 'Cooking', 'Travel'] });
  const lowered = service.moveTopic(profile.id, 0, 1); // Music down one
  assert.deepEqual(lowered.topics.map((t) => t.label), ['Cooking', 'Music', 'Travel']);
  const raised = service.moveTopic(profile.id, 1, -1); // Music back up
  assert.deepEqual(raised.topics.map((t) => t.label), ['Music', 'Cooking', 'Travel']);
  const clampedTop = service.moveTopic(profile.id, 0, -1); // cannot go above first
  assert.deepEqual(clampedTop.topics.map((t) => t.label), ['Music', 'Cooking', 'Travel']);
  const clampedBottom = service.moveTopic(profile.id, 2, 1); // cannot go below last
  assert.deepEqual(clampedBottom.topics.map((t) => t.label), ['Music', 'Cooking', 'Travel']);
});

test('removeTopic: removes by index', () => {
  const { service } = makeService();
  const profile = service.create({ topics: ['Music', 'Cooking', 'Travel'] });
  const after = service.removeTopic(profile.id, 1);
  assert.deepEqual(after.topics.map((t) => t.label), ['Music', 'Travel']);
});

test('update: patches name and topics', () => {
  const { service } = makeService();
  const profile = service.create({ name: 'Old', topics: [] });
  const updated = service.update(profile.id, { name: 'New', topics: ['Music'] });
  assert.equal(updated.name, 'New');
  assert.equal(updated.topics.length, 1);
});

test('delete: removes the profile', () => {
  const { service } = makeService();
  const a = service.create({ name: 'A' });
  const b = service.create({ name: 'B' });
  assert.equal(service.delete(a.id), true);
  assert.equal(service.get(a.id), null);
  assert.ok(service.get(b.id));
  assert.equal(service.delete('nope'), false);
});

test('ensureDefault: creates once, returns the same default afterwards', () => {
  const { service } = makeService();
  const first = service.ensureDefault();
  assert.equal(first.isDefault, true);
  const second = service.ensureDefault();
  assert.equal(second.id, first.id);
  assert.equal(service.list().length, 1);
});

test('list/get: empty storage tolerated', () => {
  const { service } = makeService();
  assert.deepEqual(service.list(), []);
  assert.equal(service.get('nope'), null);
});