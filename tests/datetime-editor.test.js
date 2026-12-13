// Regression: datetime pickers on the new-event page must be changeable
// repeatedly. The old code re-rendered on every change, which destroyed the
// input mid-editing-session and "locked" it after one change. The end≤start
// warning must also update in place (it was stringified via a missing spread).
// Self-contained: own jsdom, own helpers, time-independent (future dates).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM(
  '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
  { url: 'https://x.example/overlap/#/event/new' },
);
globalThis.window = dom.window;
globalThis.document = dom.window.document;
dom.window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });

await import('../src/app.js'); // auto-boots on #/event/new
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
await tick();

const doc = dom.window.document;
const app = () => doc.getElementById('app').textContent;
const fire = (input, type) => input.dispatchEvent(new dom.window.Event(type, { bubbles: true }));
const click = (t) => {
  const b = [...doc.querySelectorAll('button')].find((x) => x.textContent.trim() === t);
  assert.ok(b, `button not found: ${t}`);
  b.click();
};
// A date a few days in the future, so a saved event is never purged as ended.
const dayAhead = (days, time) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${time}`;
};

test('datetime pickers can be changed repeatedly; the input is never rebuilt mid-edit', async () => {
  const starts = doc.querySelector('input[aria-label="Starts at"]');
  const ends = doc.querySelector('input[aria-label="Ends at"]');
  assert.ok(starts && ends, 'date inputs present');

  // First change: the input must not be recreated (this was the lock).
  starts.value = dayAhead(2, '10:00');
  fire(starts, 'input');
  fire(starts, 'change');
  assert.equal(doc.querySelector('input[aria-label="Starts at"]'), starts, 'start input must not be rebuilt');

  // End before start → warning appears in place; input still not rebuilt.
  ends.value = dayAhead(2, '09:00');
  fire(ends, 'input');
  fire(ends, 'change');
  assert.ok(app().includes('not after the start time'), 'end≤start warning should show');
  assert.equal(doc.querySelector('input[aria-label="Ends at"]'), ends, 'end input must not be rebuilt');

  // A second change must work (the old code locked here) and clear the warning.
  ends.value = dayAhead(2, '23:00');
  fire(ends, 'input');
  fire(ends, 'change');
  assert.ok(!app().includes('not after the start time'), 'warning clears after fixing the end time');
  assert.equal(doc.querySelector('input[aria-label="Ends at"]'), ends, 'end input is still the same node');

  // Save persists the latest edited values.
  const name = doc.querySelector('input[aria-label="Event name"]');
  name.value = 'Time Test';
  fire(name, 'input');
  click('Create event');
  await tick();
  const events = JSON.parse(dom.window.localStorage.getItem('overlap.events'));
  assert.equal(events.length, 1, 'event saved');
  assert.equal(events[0].startsAt, dayAhead(2, '10:00'));
  assert.equal(events[0].endsAt, dayAhead(2, '23:00'));
});

test('required-date validation still blocks saving an empty start time', async () => {
  // The previous test's save reset the draft, so this is a fresh editor.
  dom.window.location.hash = '#/event/new';
  await tick();
  const starts = doc.querySelector('input[aria-label="Starts at"]');
  starts.value = '';
  fire(starts, 'input');
  fire(starts, 'change');
  const name = doc.querySelector('input[aria-label="Event name"]');
  name.value = 'Missing Start';
  fire(name, 'input');
  click('Create event');
  await tick();
  assert.ok(app().includes('start time is required'), 'required-date error should show');
});