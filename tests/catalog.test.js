// Unit: catalog. Self-contained — inline fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCatalogTopic, iconForTopic, isSensitiveTopic, CATALOG_TOPICS, CATALOG_GROUPS } from '../src/catalog.js';

test('preset mapping: catalog labels resolve to their icon', () => {
  assert.equal(iconForTopic({ label: 'Finance', kind: 'preset' }), '💰');
  assert.equal(iconForTopic({ label: 'Music', kind: 'preset' }), '🎵');
  assert.equal(iconForTopic({ label: 'Date?', kind: 'preset' }), '💘');
});

test('preset lookup is normalization-insensitive', () => {
  const found = findCatalogTopic('  car  repair ');
  assert.ok(found);
  assert.equal(found.label, 'Car repair');
  assert.equal(found.icon, '🚙');
});

test('user-provided emoji overrides the catalog icon', () => {
  assert.equal(iconForTopic({ label: 'Music', icon: '🎸', kind: 'preset' }), '🎸');
  // Whitespace-only icon does not override.
  assert.equal(iconForTopic({ label: 'Music', icon: '   ', kind: 'preset' }), '🎵');
});

test('custom topics fall back to the default icon', () => {
  assert.equal(iconForTopic({ label: 'Underwater basket weaving', kind: 'custom' }), '🏷️');
  assert.equal(iconForTopic({ label: 'Whatever', kind: 'custom', icon: '' }), '🏷️');
  // Custom topics keep a user icon when provided.
  assert.equal(iconForTopic({ label: 'Whatever', icon: '🌀', kind: 'custom' }), '🌀');
});

test('host topics keep their own icon (override semantics)', () => {
  assert.equal(iconForTopic({ label: 'Q3 Roadmap', icon: '🗺️', kind: 'host' }), '🗺️');
  assert.equal(iconForTopic({ label: 'Q3 Roadmap', kind: 'host' }), '🏷️');
});

test('sensitive flags: only the catalog Date? is sensitive', () => {
  assert.ok(isSensitiveTopic({ label: 'Date?', kind: 'preset' }));
  assert.ok(!isSensitiveTopic({ label: 'Music', kind: 'preset' }));
  assert.ok(!isSensitiveTopic({ label: 'Date?', kind: 'custom' }));
  assert.ok(!isSensitiveTopic({ label: 'Date?', kind: 'host' }));
});

test('catalog shape sanity', () => {
  assert.ok(CATALOG_GROUPS.length >= 5);
  assert.ok(CATALOG_TOPICS.length >= 40);
  // Every catalog topic has a non-empty label and icon.
  for (const t of CATALOG_TOPICS) {
    assert.ok(t.label && t.icon, `topic ${t.label} missing label/icon`);
  }
  // Sensitive topics are exactly the flagged ones.
  const sensitive = CATALOG_TOPICS.filter((t) => t.sensitive).map((t) => t.label);
  assert.deepEqual(sensitive, ['Date?']);
});