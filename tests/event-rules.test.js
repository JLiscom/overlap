// Unit: event rules — topic validity matrix + window status boundaries.
// Self-contained — inline fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTopicAllowed, profileValidity, eventWindowStatus, eventTopicOptions, isLcd } from '../src/rules.js';

const baseEvent = {
  id: 'e1',
  mode: 'match',
  useDefaults: true,
  freeText: true,
  customTopics: [{ label: 'Q3 Roadmap', icon: '🗺️' }],
};

test('preset topics are valid iff defaults are on', () => {
  assert.ok(isTopicAllowed({ label: 'Music', kind: 'preset' }, baseEvent));
  assert.ok(!isTopicAllowed({ label: 'Music', kind: 'preset' }, { ...baseEvent, useDefaults: false }));
});

test('host topics override defaults-off (valid even when defaults are off)', () => {
  const off = { ...baseEvent, useDefaults: false };
  assert.ok(isTopicAllowed({ label: 'Q3 Roadmap', kind: 'host' }, off));
  assert.ok(!isTopicAllowed({ label: 'Music', kind: 'preset' }, off));
});

test('host topics are only valid in the event that defines them', () => {
  assert.ok(!isTopicAllowed({ label: 'Q3 Roadmap', kind: 'host' }, { ...baseEvent, customTopics: [] }));
  assert.ok(!isTopicAllowed({ label: 'Other Event Topic', kind: 'host' }, baseEvent));
});

test('host topic matching is normalization-insensitive', () => {
  assert.ok(isTopicAllowed({ label: 'q3   roadmap', kind: 'host' }, baseEvent));
});

test('free-text topics are valid iff freeText is on', () => {
  assert.ok(isTopicAllowed({ label: 'My own thing', kind: 'custom' }, baseEvent));
  assert.ok(!isTopicAllowed({ label: 'My own thing', kind: 'custom' }, { ...baseEvent, freeText: false }));
});

test('unknown/missing kinds and labels are invalid', () => {
  assert.ok(!isTopicAllowed({ label: 'Music' }, baseEvent)); // no kind
  assert.ok(!isTopicAllowed({ label: '', kind: 'preset' }, baseEvent));
  assert.ok(!isTopicAllowed(null, baseEvent));
  assert.ok(!isTopicAllowed({ label: 'Music', kind: 'preset' }, null));
});

test('profile validity: null/missing profile', () => {
  const r = profileValidity(null, baseEvent);
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'missing');
});

test('profile validity: empty profile', () => {
  const r = profileValidity({ id: 'p', topics: [] }, baseEvent);
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'empty');
});

test('profile validity: profile linked to another event is blocked', () => {
  const r = profileValidity({ id: 'p', eventId: 'other', topics: [{ label: 'Music', kind: 'preset' }] }, baseEvent);
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'other-event');
});

test('profile validity: profile with ONLY disallowed topics is blocked (defaults off)', () => {
  const off = { ...baseEvent, useDefaults: false };
  const r = profileValidity({ id: 'p', topics: [{ label: 'Music', kind: 'preset' }] }, off);
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'topics');
  assert.equal(r.dropped.length, 1);
  assert.equal(r.allowed.length, 0);
});

test('profile validity: partial drops are still usable — allowed topics sent, dropped listed', () => {
  const noFreeText = { ...baseEvent, freeText: false };
  const r = profileValidity({
    id: 'p',
    topics: [
      { label: 'Music', kind: 'preset' },
      { label: 'My private thing', kind: 'custom' },
    ],
  }, noFreeText);
  assert.equal(r.valid, true, 'the profile remains usable');
  assert.equal(r.reason, null);
  assert.deepEqual(r.allowed.map((t) => t.label), ['Music']);
  assert.deepEqual(r.dropped.map((t) => t.label), ['My private thing']);
});

test('profile validity: partial drops also apply when defaults are off (host topics survive)', () => {
  const off = { ...baseEvent, useDefaults: false };
  const r = profileValidity({
    id: 'p',
    topics: [
      { label: 'Q3 Roadmap', kind: 'host' },
      { label: 'Music', kind: 'preset' },
    ],
  }, off);
  assert.equal(r.valid, true);
  assert.deepEqual(r.allowed.map((t) => t.label), ['Q3 Roadmap']);
  assert.deepEqual(r.dropped.map((t) => t.label), ['Music']);
});

test('profile validity: valid profile passes', () => {
  const r = profileValidity({ id: 'p', topics: [{ label: 'Music', kind: 'preset' }, { label: 'Q3 Roadmap', kind: 'host' }] }, baseEvent);
  assert.equal(r.valid, true);
  assert.equal(r.reason, null);
});

test('window status: open when no times set', () => {
  const now = new Date('2026-06-15T12:00:00');
  assert.equal(eventWindowStatus({ startsAt: '', endsAt: '' }, now), 'open');
});

test('window status boundaries: not-started before start, open at start', () => {
  const now = new Date('2026-06-15T12:00:00');
  assert.equal(eventWindowStatus({ startsAt: '2026-06-15T13:00', endsAt: '' }, now), 'not-started');
  assert.equal(eventWindowStatus({ startsAt: '2026-06-15T12:00', endsAt: '' }, now), 'open'); // exactly at start
});

test('window status boundaries: open before end, ended at/after end', () => {
  const now = new Date('2026-06-15T12:00:00');
  assert.equal(eventWindowStatus({ startsAt: '', endsAt: '2026-06-15T12:01' }, now), 'open');
  assert.equal(eventWindowStatus({ startsAt: '', endsAt: '2026-06-15T12:00' }, now), 'ended'); // exactly at end
  assert.equal(eventWindowStatus({ startsAt: '', endsAt: '2026-06-15T11:00' }, now), 'ended');
});

test('window status: garbage/unparseable dates are ignored (stay open)', () => {
  const now = new Date('2026-06-15T12:00:00');
  assert.equal(eventWindowStatus({ startsAt: 'not-a-date', endsAt: 'also-not' }, now), 'open');
  assert.equal(eventWindowStatus({ startsAt: 'not-a-date', endsAt: '2020-01-01T00:00' }, now), 'ended');
});

test('eventTopicOptions reflects host config', () => {
  const opts = eventTopicOptions(baseEvent);
  assert.equal(opts.presetsAllowed, true);
  assert.equal(opts.freeTextAllowed, true);
  assert.equal(opts.hostTopics.length, 1);
  const off = eventTopicOptions({ ...baseEvent, useDefaults: false, freeText: false });
  assert.equal(off.presetsAllowed, false);
  assert.equal(off.freeTextAllowed, false);
});

test('isLcd', () => {
  assert.ok(isLcd({ mode: 'lcd' }));
  assert.ok(!isLcd({ mode: 'match' }));
  assert.ok(!isLcd(null));
});