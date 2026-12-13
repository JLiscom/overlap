// DOM smoke (b): defaults-off auto-create + constrained editor → save → QR
// screen; expired-event purge → locked screen; LCD event → ranked results;
// transfer QR (red) + import flow. Self-contained: own jsdom, own fixtures,
// own helpers. Runs in its own process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createHash } from 'node:crypto';
import { buildEventPayload, buildMatchPayload, buildTransferPayload, encodeBase64Url } from '../src/payload.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
const hashWith = (salt) => (label) =>
  createHash('sha256').update(label.normalize('NFKC').replace(/\s+/g, '').toUpperCase() + salt).digest('hex').slice(0, 16);

const LCD_SALT = 'd'.repeat(32);
const CO_SALT = 'e'.repeat(32);

// --- own environment + fixtures ---
const dom = new JSDOM(
  '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
  { url: 'https://x.example/overlap/' },
);
globalThis.window = dom.window;
globalThis.document = dom.window.document;
dom.window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });

dom.window.localStorage.setItem('overlap.events', JSON.stringify([
  {
    id: 'ev-old', name: 'Old mixer', mode: 'match',
    startsAt: '2020-01-01T00:00', endsAt: '2020-01-01T23:59',
    useDefaults: true, customTopics: [], freeText: true, showNames: false,
    salt: 'x'.repeat(32), myName: '', setupProfileId: null,
    createdAt: '2020-01-01T00:00:00.000Z',
  },
  {
    id: 'ev-lcd', name: 'Game night', mode: 'lcd',
    startsAt: '', endsAt: '',
    useDefaults: true, customTopics: [], freeText: true, showNames: false,
    salt: LCD_SALT, myName: '', setupProfileId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]));
dom.window.localStorage.setItem('overlap.profiles', JSON.stringify([
  {
    id: 'default', name: 'My interests', isDefault: true, eventId: null,
    topics: [
      { label: 'Biking', icon: '', kind: 'preset', sensitive: false },
      { label: 'Hiking', icon: '', kind: 'preset', sensitive: false },
      { label: 'Sleeping', icon: '', kind: 'preset', sensitive: false },
      { label: 'Eating', icon: '', kind: 'preset', sensitive: false },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]));

await import('../src/app.js'); // auto-boots; purge runs on first render
await tick();

const doc = dom.window.document;
const appText = () => doc.getElementById('app').textContent;
const clickByText = (text) => {
  const btn = [...doc.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  assert.ok(btn, `button not found: ${text}`);
  btn.click();
};
const clickChip = (label) => {
  const chipEl = [...doc.querySelectorAll('button.chip')].find((b) => b.textContent.includes(label));
  assert.ok(chipEl, `chip not found: ${label}`);
  chipEl.click();
};
const storedEvents = () => JSON.parse(dom.window.localStorage.getItem('overlap.events'));
const storedProfiles = () => JSON.parse(dom.window.localStorage.getItem('overlap.profiles'));
const storedSettings = () => JSON.parse(dom.window.localStorage.getItem('overlap.settings'));

test('scenario 1: expired event is purged on start; scanning its old code shows the locked screen', async () => {
  const ids = storedEvents().map((e) => e.id);
  assert.deepEqual(ids, ['ev-lcd'], 'expired event must be purged with its salt');
  assert.ok(!JSON.stringify(storedEvents()).includes('x'.repeat(32)), 'salt must be gone');

  dom.window.location.hash = '#/event/ev-old';
  await tick();
  assert.ok(appText().includes('Locked'));
  assert.ok(appText().includes('not on this device'));
});

test('scenario 2: defaults-off scan auto-creates an unselected profile and a constrained editor', async () => {
  const coPayload = buildEventPayload({
    id: 'ev-co', name: 'Corporate mixer', mode: 'match', startsAt: '', endsAt: '',
    useDefaults: false, customTopics: [{ label: 'Q3 Roadmap', icon: '🗺️' }],
    freeText: false, showNames: false, salt: CO_SALT,
  });
  dom.window.location.hash = '#i=' + encodeBase64Url(JSON.stringify(coPayload));
  await tick();

  assert.ok(storedEvents().some((e) => e.id === 'ev-co'));
  const eventProfiles = storedProfiles().filter((p) => p.eventId === 'ev-co');
  assert.equal(eventProfiles.length, 1, 'participant profile auto-created');
  assert.equal(eventProfiles[0].topics.length, 0, 'created unselected/empty');

  assert.ok(dom.window.location.hash.startsWith('#/event/ev-co/profile/'), 'routed to the profile editor');
  // Constrained editor: no catalog, no free-text input — only host topics.
  assert.ok(!appText().includes('Default topics'), 'catalog must not be offered');
  assert.ok(!appText().includes('Finance'), 'catalog chips must not appear');
  assert.ok(!doc.querySelector('input[aria-label="Custom topic"]'), 'free-text input must be absent');
  assert.ok(appText().includes('Event topics'));
  clickChip('Q3 Roadmap');
  await tick();
  const withTopic = storedProfiles().find((p) => p.eventId === 'ev-co');
  assert.equal(withTopic.topics.length, 1);
  assert.equal(withTopic.topics[0].kind, 'host');

  clickByText('Done');
  await tick();
  // Done returns home, consistent with standalone profile edits (not event details).
  assert.equal(dom.window.location.hash, '#/');
});

test('scenario 2b: the event view shows the black setup QR inline; no edit flow, delete offered', async () => {
  dom.window.location.hash = '#/';
  await tick();
  dom.window.location.hash = '#/event/ev-co';
  await tick();
  const section = [...doc.querySelectorAll('.card')].find((s) => s.textContent.includes('Event setup QR'));
  assert.ok(section);
  const svg = section.querySelector('.qr-holder svg');
  assert.ok(svg);
  assert.ok(svg.innerHTML.includes('fill="#000000"'), 'setup QR must be black');
  // Events are not editable; deletion is offered instead.
  assert.ok(!appText().includes('Edit event'));
  assert.ok(appText().includes('Delete event'));
  // The dedicated QR sub-panel routes are gone.
  dom.window.location.hash = '#/event/ev-co/qr';
  await tick();
  assert.ok(appText().includes('Not something I recognize') || appText().includes('Locked'));
});

test('scenario 3: LCD event → ranked results (Hiking first, fixed top 3)', async () => {
  const h = hashWith(LCD_SALT);
  // Their list order defines their ranks: Sleeping(1), Eating(2), Hiking(3), Biking(4).
  const theirHashes = [h('Sleeping'), h('Eating'), h('Hiking'), h('Biking')];
  dom.window.location.hash = '#i=' + encodeBase64Url(JSON.stringify(buildMatchPayload({ eventId: 'ev-lcd', hashes: theirHashes })));
  await tick();

  assert.ok(appText().includes('Incoming match'));
  // Only the default profile is valid here (the ev-co profile belongs to another event).
  const cards = [...doc.querySelectorAll('.profile-select-list .profile-card')];
  assert.equal(cards.length, 1);
  assert.ok(doc.querySelector('.profile-active'), 'default profile pre-selected');

  clickByText('Match');
  await tick();
  assert.ok(appText().includes('Show this QR to them'));

  clickByText('Continue');
  await tick();
  const rows = [...doc.querySelectorAll('.lcd-row .topic-label')].map((n) => n.textContent);
  // A=[Biking(1),Hiking(2),Sleeping(3),Eating(4)], B=[Sleeping(1),Eating(2),Hiking(3),Biking(4)].
  // Sums: Sleeping 4, Hiking 5 (spread 3), Biking 5 (spread 4), Eating 6 → least to greatest.
  // Display is the fixed top 3.
  assert.deepEqual(rows, ['Sleeping', 'Hiking', 'Biking']);
  assert.ok(!doc.querySelector('button.stepper, .stepper'), 'no stepper on the results screen');
});

test('scenario 4: transfer QR is red behind a confirmation; import replaces data wholesale', async () => {
  dom.window.location.hash = '#/transfer';
  await tick();
  assert.ok(appText().includes('Are you sure this is not for matches?'));

  clickByText('I\u2019m sure — show the transfer QR');
  await tick();
  const section = [...doc.querySelectorAll('.card')].find((s) => s.textContent.includes('Transfer QR'));
  assert.ok(section);
  const svg = section.querySelector('.qr-holder svg');
  assert.ok(svg);
  assert.ok(svg.innerHTML.includes('fill="#dc2626"'), 'transfer QR must be red');
  assert.ok(section.querySelector('.qr-url'), 'transfer URL with copy support must be shown');

  // Incoming transfer code → explicit confirm → replace.
  const transferPayload = buildTransferPayload({
    profiles: [{ id: 'tp', name: 'Imported', isDefault: true, eventId: null, topics: [], createdAt: '2026-01-01T00:00:00.000Z' }],
    settings: { lcdCount: 2, theme: 'light' },
  });
  dom.window.location.hash = '#i=' + encodeBase64Url(JSON.stringify(transferPayload));
  await tick();
  assert.ok(appText().includes('Transfer code scanned'));
  assert.ok(appText().includes('REPLACE all profiles and settings'));

  clickByText('Import & replace my data');
  await tick();
  assert.deepEqual(storedProfiles().map((p) => p.id), ['tp'], 'profiles replaced wholesale');
  assert.equal(storedSettings().theme, 'light');
  assert.equal(dom.window.location.hash, '#/');
});