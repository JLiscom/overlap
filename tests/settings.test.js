// Unit: settings service. Self-contained — inline storage fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSettingsService } from '../src/services/settingsService.js';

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

test('defaults: theme auto (the only setting)', () => {
  const settings = createSettingsService({ storage: makeStorage() });
  assert.deepEqual(settings.get(), { theme: 'auto' });
});

test('partial update: only the patched field changes', () => {
  const settings = createSettingsService({ storage: makeStorage() });
  const next = settings.update({ theme: 'dark' });
  assert.deepEqual(next, { theme: 'dark' });
  assert.deepEqual(settings.get(), { theme: 'dark' });
  const next2 = settings.update({ theme: 'light' });
  assert.deepEqual(next2, { theme: 'light' });
});

test('invalid theme is ignored', () => {
  const settings = createSettingsService({ storage: makeStorage() });
  assert.equal(settings.update({ theme: 'neon' }).theme, 'auto');
  assert.equal(settings.update({ theme: 'light' }).theme, 'light');
  assert.equal(settings.update({ theme: 'garbage' }).theme, 'light'); // stays previous
});

test('reset: back to defaults', () => {
  const settings = createSettingsService({ storage: makeStorage() });
  settings.update({ theme: 'dark' });
  assert.deepEqual(settings.reset(), { theme: 'auto' });
  assert.deepEqual(settings.get(), { theme: 'auto' });
});

test('missing setting = auto (corrupt/absent storage tolerated)', () => {
  const settings = createSettingsService({ storage: makeStorage({ settings: 'not-json{{' }) });
  assert.deepEqual(settings.get(), { theme: 'auto' });
});

test('garbage stored values fall back to defaults', () => {
  const storage = makeStorage({ settings: JSON.stringify({ theme: 'banana' }) });
  const settings = createSettingsService({ storage });
  assert.deepEqual(settings.get(), { theme: 'auto' });
});

test('legacy lcdCount in stored settings is ignored (LCD is not configurable)', () => {
  const storage = makeStorage({ settings: JSON.stringify({ lcdCount: 7, theme: 'dark' }) });
  const settings = createSettingsService({ storage });
  assert.deepEqual(settings.get(), { theme: 'dark' });
});