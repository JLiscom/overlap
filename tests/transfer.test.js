// Unit: transfer service. Self-contained — inline storage fake and fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTransferService } from '../src/services/transferService.js';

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

test('export: returns exactly the stored profiles and settings', () => {
  const profiles = [
    { id: 'p1', name: 'New people', isDefault: true, topics: [{ label: 'Music', icon: '🎵', kind: 'preset' }] },
    { id: 'p2', name: 'Conference', isDefault: false, eventId: 'ev1', topics: [{ label: 'AI', icon: '🤖', kind: 'custom' }] },
  ];
  const settings = { lcdCount: 5, theme: 'dark' };
  const storage = makeStorage({
    profiles: JSON.stringify(profiles),
    settings: JSON.stringify(settings),
  });
  const transfer = createTransferService({ storage });
  const exported = transfer.exportData();
  assert.deepEqual(exported.profiles, profiles);
  assert.deepEqual(exported.settings, settings);
});

test('import: replaces all profiles and settings wholesale', () => {
  const storage = makeStorage({
    profiles: JSON.stringify([{ id: 'old', name: 'Old', topics: [] }]),
    settings: JSON.stringify({ lcdCount: 8, theme: 'light' }),
  });
  const transfer = createTransferService({ storage });
  const incoming = {
    profiles: [{ id: 'new1', name: 'Imported A', topics: [] }, { id: 'new2', name: 'Imported B', topics: [] }],
    settings: { lcdCount: 2, theme: 'dark' },
  };
  transfer.importData(incoming);
  assert.deepEqual(storage.get('profiles').map((p) => p.id), ['new1', 'new2']);
  assert.deepEqual(storage.get('settings'), { lcdCount: 2, theme: 'dark' });
});

test('import: old data is gone (no merge)', () => {
  const storage = makeStorage({
    profiles: JSON.stringify([{ id: 'old', name: 'Old', topics: [] }]),
    settings: JSON.stringify({ lcdCount: 8, theme: 'light' }),
  });
  const transfer = createTransferService({ storage });
  transfer.importData({ profiles: [], settings: {} });
  assert.deepEqual(storage.get('profiles'), []);
  assert.deepEqual(storage.get('settings'), {});
});

test('empty storage tolerance: export from empty storage', () => {
  const transfer = createTransferService({ storage: makeStorage() });
  const exported = transfer.exportData();
  assert.deepEqual(exported, { profiles: [], settings: {} });
});

test('empty storage tolerance: import with missing fields defaults safely', () => {
  const storage = makeStorage();
  const transfer = createTransferService({ storage });
  transfer.importData({});
  assert.deepEqual(storage.get('profiles'), []);
  assert.deepEqual(storage.get('settings'), {});
  transfer.importData(null);
  assert.deepEqual(storage.get('profiles'), []);
});

test('export tolerates corrupt stored data', () => {
  const storage = makeStorage({ profiles: '{{corrupt', settings: '[1,2,3]' });
  const transfer = createTransferService({ storage });
  const exported = transfer.exportData();
  assert.deepEqual(exported.profiles, []);
  assert.deepEqual(exported.settings, {});
});