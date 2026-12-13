// Unit: router. Self-contained — fake win inline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../src/router.js';

function makeWin(hash = '') {
  const win = {
    location: { hash },
    addEventListener(_type, fn) {
      win._onChange = fn;
    },
  };
  return win;
}

test('empty hash → home', () => {
  const router = createRouter({ win: makeWin('') });
  assert.equal(router.current().view, 'home');
  const router2 = createRouter({ win: makeWin('#') });
  assert.equal(router2.current().view, 'home');
});

test('param capture: /profile/:id', () => {
  const router = createRouter({ win: makeWin('#/profile/abc-123') });
  const route = router.current();
  assert.equal(route.view, 'profile-edit');
  assert.equal(route.params.id, 'abc-123');
});

test('multi-segment: /event/:id/profile/:profileId', () => {
  const router = createRouter({ win: makeWin('#/event/ev9/profile/new') });
  const route = router.current();
  assert.equal(route.view, 'event-profile');
  assert.equal(route.params.id, 'ev9');
  assert.equal(route.params.profileId, 'new');
});

test('static routes resolve', () => {
  const win = makeWin('');
  const router = createRouter({ win });
  for (const [hash, view] of [
    ['#/profile/new', 'profile-new'],
    ['#/event/new', 'event-new'],
    ['#/event/ev1', 'event'],
    ['#/transfer', 'transfer'],
    ['#/settings', 'settings'],
  ]) {
    win.location.hash = hash;
    assert.equal(router.current().view, view, `hash ${hash}`);
  }
});

test('removed flows: event edit and QR sub-panels are no longer routes', () => {
  for (const hash of ['#/event/ev1/edit', '#/event/ev1/qr', '#/event/ev1/qr/prof2']) {
    const router = createRouter({ win: makeWin(hash) });
    assert.equal(router.current().view, 'not-found', `hash ${hash}`);
  }
});

test('/event/new is not captured as /event/:id', () => {
  const router = createRouter({ win: makeWin('#/event/new') });
  assert.equal(router.current().view, 'event-new');
});

test('no match → not-found', () => {
  const router = createRouter({ win: makeWin('#/nope') });
  assert.equal(router.current().view, 'not-found');
  const router2 = createRouter({ win: makeWin('#/event/ev1/unknown-sub') });
  assert.equal(router2.current().view, 'not-found');
  const router3 = createRouter({ win: makeWin('#/a/b/c/d/e') });
  assert.equal(router3.current().view, 'not-found');
});

test('incoming payload hash is a special view', () => {
  const router = createRouter({ win: makeWin('#i=eyJrIjoi…') });
  assert.equal(router.current().view, 'incoming');
});

test('navigate sets the hash; same hash does not fire', () => {
  const win = makeWin('');
  const router = createRouter({ win });
  const changed = router.navigate('/settings');
  assert.equal(changed, true);
  assert.equal(win.location.hash, '#/settings');
  const same = router.navigate('/settings');
  assert.equal(same, false);
});

test('onChange fires with the current route on hashchange', () => {
  const win = makeWin('#/');
  const router = createRouter({ win });
  let last = null;
  router.onChange((route) => {
    last = route;
  });
  win.location.hash = '#/settings';
  win._onChange(); // simulate the browser's hashchange dispatch
  assert.ok(last);
  assert.equal(last.view, 'settings');
});

test('percent-encoded params are decoded', () => {
  const router = createRouter({ win: makeWin('#/profile/a%20b') });
  assert.equal(router.current().params.id, 'a b');
});