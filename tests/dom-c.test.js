// DOM smoke (c): theme buttons → data-theme on <html> + persisted setting.
// Self-contained: own jsdom, own controllable matchMedia fake, own helpers.
// Runs in its own process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// --- own environment: controllable system preference ---
let systemDark = false;
const listeners = [];
const dom = new JSDOM(
  '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
  { url: 'https://x.example/overlap/' },
);
globalThis.window = dom.window;
globalThis.document = dom.window.document;
dom.window.matchMedia = (q) => ({
  get matches() {
    return systemDark;
  },
  media: q,
  addEventListener(_type, fn) {
    listeners.push(fn);
  },
  removeEventListener(_type, fn) {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  },
});
const setSystemDark = (value) => {
  systemDark = value;
  for (const fn of [...listeners]) fn({ matches: value });
};

// No settings seeded at all → missing setting must behave as 'auto'.
await import('../src/app.js'); // auto-boots
await tick();

const doc = dom.window.document;
const appText = () => doc.getElementById('app').textContent;
const currentTheme = () => doc.documentElement.getAttribute('data-theme');
const storedTheme = () => (JSON.parse(dom.window.localStorage.getItem('overlap.settings') || '{}').theme);
const clickByText = (text) => {
  const btn = [...doc.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  assert.ok(btn, `button not found: ${text}`);
  btn.click();
};
const goSettings = async () => {
  dom.window.location.hash = '#/settings';
  await tick();
};

test('missing setting = auto: follows a light system at boot', () => {
  assert.equal(currentTheme(), 'light');
  assert.equal(appText().includes('Overlap'), true);
});

test('Dark button applies immediately and persists', async () => {
  await goSettings();
  clickByText('Dark');
  await tick();
  assert.equal(currentTheme(), 'dark');
  assert.equal(storedTheme(), 'dark');
});

test('Auto button restores system-following behaviour', async () => {
  clickByText('Auto (system)');
  await tick();
  assert.equal(storedTheme(), 'auto');
  assert.equal(currentTheme(), 'light'); // system is still light
});

test('system theme change re-applies while in auto mode', async () => {
  setSystemDark(true);
  await tick();
  assert.equal(currentTheme(), 'dark');
});

test('explicit Light overrides a dark system', async () => {
  clickByText('Light');
  await tick();
  assert.equal(currentTheme(), 'light');
  assert.equal(storedTheme(), 'light');
  // System still dark, but the explicit setting wins.
  setSystemDark(true);
  await tick();
  assert.equal(currentTheme(), 'light');
});

test('explicit Dark wins over a light system', async () => {
  setSystemDark(false);
  clickByText('Dark');
  await tick();
  assert.equal(currentTheme(), 'dark');
  assert.equal(storedTheme(), 'dark');
});