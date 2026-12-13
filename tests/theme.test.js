// Unit: theme controller. Self-contained — fake win/doc/matchMedia inline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createThemeController } from '../src/services/themeController.js';

// Inline fake matchMedia with controllable system preference + listener dispatch.
function makeFakeMatchMedia(initialMatches = false) {
  const listeners = [];
  let matches = initialMatches;
  return {
    mq: {
      get matches() {
        return matches;
      },
      media: '(prefers-color-scheme: dark)',
      addEventListener(_type, fn) {
        listeners.push(fn);
      },
      removeEventListener(_type, fn) {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      },
    },
    setMatches(value) {
      matches = value;
      for (const fn of [...listeners]) fn({ matches: value });
    },
    listenerCount: () => listeners.length,
  };
}

function makeDoc() {
  const attrs = {};
  return {
    attrs,
    documentElement: {
      setAttribute(name, value) {
        attrs[name] = value;
      },
    },
  };
}

function makeController({ theme, systemDark = false }) {
  const fakeMm = makeFakeMatchMedia(systemDark);
  const win = { matchMedia: (q) => (q === '(prefers-color-scheme: dark)' ? fakeMm.mq : { matches: false, addEventListener() {}, removeEventListener() {} }) };
  const doc = makeDoc();
  const settings = { get: () => ({ theme }) };
  const controller = createThemeController({ settings, win, doc });
  return { controller, doc, fakeMm };
}

test('auto + system dark → data-theme dark', () => {
  const { controller, doc } = makeController({ theme: 'auto', systemDark: true });
  assert.equal(controller.apply(), 'dark');
  assert.equal(doc.attrs['data-theme'], 'dark');
});

test('auto + system light → data-theme light', () => {
  const { controller, doc } = makeController({ theme: 'auto', systemDark: false });
  assert.equal(controller.apply(), 'light');
  assert.equal(doc.attrs['data-theme'], 'light');
});

test('explicit light wins over system dark', () => {
  const { controller, doc } = makeController({ theme: 'light', systemDark: true });
  assert.equal(controller.apply(), 'light');
  assert.equal(doc.attrs['data-theme'], 'light');
});

test('explicit dark wins over system light', () => {
  const { controller, doc } = makeController({ theme: 'dark', systemDark: false });
  assert.equal(controller.apply(), 'dark');
  assert.equal(doc.attrs['data-theme'], 'dark');
});

test('missing setting (= auto) follows the system', () => {
  const fakeMm = makeFakeMatchMedia(true);
  const win = { matchMedia: (q) => (q === '(prefers-color-scheme: dark)' ? fakeMm.mq : { matches: false }) };
  const doc = makeDoc();
  const settings = { get: () => ({}) }; // no theme at all
  const controller = createThemeController({ settings, win, doc });
  assert.equal(controller.apply(), 'dark');
  assert.equal(doc.attrs['data-theme'], 'dark');
});

test('system theme change re-applies via watch()', () => {
  const { controller, doc, fakeMm } = makeController({ theme: 'auto', systemDark: false });
  controller.apply();
  assert.equal(doc.attrs['data-theme'], 'light');
  controller.watch();
  assert.equal(fakeMm.listenerCount(), 1);
  fakeMm.setMatches(true); // system flipped to dark
  assert.equal(doc.attrs['data-theme'], 'dark');
});

test('watch() works without matchMedia support (no crash)', () => {
  const doc = makeDoc();
  const settings = { get: () => ({ theme: 'auto' }) };
  const controller = createThemeController({ settings, win: {}, doc });
  const unsub = controller.watch();
  assert.equal(controller.apply(), 'light'); // no matchMedia → treated as light
  assert.equal(typeof unsub, 'function');
  unsub();
});