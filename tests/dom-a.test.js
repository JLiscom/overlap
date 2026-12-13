// DOM smoke (a): home → scan event QR → name capture → match QR → scan the
// other person's QR → results → reset. Self-contained: own jsdom instance,
// own localStorage fixtures, own helpers. Runs in its own process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createHash } from 'node:crypto';
import { buildEventPayload, buildMatchPayload, encodeBase64Url, decodeBase64Url } from '../src/payload.js';

const SALT = 'b'.repeat(32);
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
const expectedHash = (label) =>
  createHash('sha256').update(label.normalize('NFKC').replace(/\s+/g, '').toUpperCase() + SALT).digest('hex').slice(0, 16);

// --- own environment + fixtures (nothing shared with other test files) ---
const eventPayload = buildEventPayload({
  id: 'ev-a', name: 'Happy Hour', mode: 'match', startsAt: '', endsAt: '',
  useDefaults: true, customTopics: [], freeText: true, showNames: true, salt: SALT,
});
const dom = new JSDOM(
  '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
  { url: 'https://x.example/overlap/#i=' + encodeBase64Url(JSON.stringify(eventPayload)) },
);
globalThis.window = dom.window;
globalThis.document = dom.window.document;
dom.window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
dom.window.localStorage.setItem('overlap.profiles', JSON.stringify([
  {
    id: 'default', name: 'My interests', isDefault: true, eventId: null,
    topics: [
      { label: 'Music', icon: '', kind: 'preset', sensitive: false },
      { label: 'Cooking', icon: '', kind: 'preset', sensitive: false },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]));

await import('../src/app.js'); // auto-boots against the jsdom globals
await tick();

const doc = dom.window.document;
const appText = () => doc.getElementById('app').textContent;
const clickByText = (text) => {
  const btn = [...doc.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  assert.ok(btn, `button not found: ${text}`);
  btn.click();
};
const sectionByText = (text) =>
  [...doc.querySelectorAll('.card')].find((s) => s.textContent.includes(text));
const payloadFromUrl = (url) => JSON.parse(decodeBase64Url(url.split('#i=')[1]));

test('step 1: scanning the event QR joins the event and prompts for a name', () => {
  const events = JSON.parse(dom.window.localStorage.getItem('overlap.events'));
  assert.equal(events.length, 1);
  assert.equal(events[0].id, 'ev-a');
  assert.equal(events[0].name, 'Happy Hour');
  assert.equal(events[0].salt, SALT);
  assert.equal(dom.window.location.hash, '#/event/ev-a');
  assert.ok(appText().includes('Add your name'), 'name prompt should be shown');
});

test('step 2: name capture stores myName; the setup QR turns yellow (name being sent)', async () => {
  const input = doc.querySelector('input[aria-label="Your name"]');
  assert.ok(input);
  input.value = 'Sam';
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  clickByText('Save name');
  await tick();
  const events = JSON.parse(dom.window.localStorage.getItem('overlap.events'));
  assert.equal(events[0].myName, 'Sam');
  // A name is now being sent → the event setup QR is yellow and says why.
  const setupSection = sectionByText('Event setup QR');
  assert.ok(setupSection, 'setup QR section missing on the event view');
  const setupSvg = setupSection.querySelector('.qr-holder svg');
  assert.ok(setupSvg.innerHTML.includes('fill="#eab308"'), 'setup QR must be yellow when a name is being sent');
  assert.ok(setupSection.textContent.includes('your name (Sam) is being sent'), 'the text under the QR must explain the color');
});

test('step 3: home shows the yellow (named) match QR built from the default profile', async () => {
  dom.window.location.hash = '#/';
  await tick();
  const matchSection = sectionByText('Your match QR');
  assert.ok(matchSection, 'match QR section missing');
  const svg = matchSection.querySelector('.qr-holder svg');
  assert.ok(svg, 'QR svg missing');
  assert.ok(svg.innerHTML.includes('fill="#eab308"'), 'match QR with a name must be yellow');
  assert.ok(matchSection.textContent.includes('your name (Sam) is being sent'), 'the text under the QR must explain the color');
  // Profiles are editable even here, with or without an event.
  assert.ok(doc.querySelector('a[href="#/profile/default"]'), 'Edit link must be present on profile cards');
  const payload = payloadFromUrl(matchSection.querySelector('.qr-url').value);
  assert.equal(payload.k, 'match');
  assert.equal(payload.e, 'ev-a');
  assert.deepEqual(payload.t, [expectedHash('Music'), expectedHash('Cooking')]);
  assert.equal(payload.n, 'Sam');
  assert.ok(!('salt' in payload), 'match QR must never carry the salt');
  const json = JSON.stringify(payload);
  assert.ok(!json.includes('Music') && !json.includes('Cooking'), 'no plaintext topics in the match QR');
});

test('step 4: scanning the other person\u2019s QR leads to comparison', async () => {
  const theirHashes = [expectedHash('Cooking'), expectedHash('Travel')];
  dom.window.location.hash = '#i=' + encodeBase64Url(JSON.stringify(buildMatchPayload({ eventId: 'ev-a', hashes: theirHashes, name: 'Alex' })));
  await tick();
  assert.ok(appText().includes('Matches with Alex'), 'scanner should see the presenter\u2019s name');
  assert.ok(appText().includes('shared 2 hashed topics'));
  clickByText('Match');
  await tick();
});

test('step 5: the scanner presents their own yellow QR (name rides along, no salt)', () => {
  assert.ok(appText().includes('Show this QR to them'));
  const presentedSection = sectionByText('Your match QR') || sectionByText('Matches with Alex');
  const svg = presentedSection.querySelector('.qr-holder svg');
  assert.ok(svg);
  assert.ok(svg.innerHTML.includes('fill="#eab308"'), 'a name in the payload makes the QR yellow');
  const payload = payloadFromUrl(presentedSection.querySelector('.qr-url').value);
  assert.equal(payload.k, 'match');
  assert.equal(payload.n, 'Sam'); // my name rides along
  assert.deepEqual(payload.t, [expectedHash('Music'), expectedHash('Cooking')]);
  assert.ok(!('salt' in payload));
});

test('step 6: continue shows the results (shared interest + conversation-starter framing available)', async () => {
  clickByText('Continue');
  await tick();
  assert.ok(appText().includes('You share 1 interest'));
  assert.ok(appText().includes('Cooking'));
  assert.ok(!appText().includes('No interests in common'), 'there IS a match here');
  assert.ok(appText().includes('Show my QR again'));
  assert.ok(appText().includes('Reset'));
});

test('step 7: show-my-QR-again returns to the presented QR; reset clears and returns home', async () => {
  clickByText('Show my QR again');
  await tick();
  assert.ok(appText().includes('Show this QR to them'));
  clickByText('Continue');
  await tick();
  clickByText('Reset');
  await tick();
  assert.equal(dom.window.location.hash, '#/');
  assert.equal(dom.window.sessionStorage.getItem('overlap.pending'), null);
  assert.ok(appText().includes('Your profiles'));
});