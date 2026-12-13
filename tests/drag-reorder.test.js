// Regression: drag-reordering must move a topic multiple positions, not get
// stuck after one move. Self-contained: own jsdom, own layout mock, own helpers.
// jsdom has no PointerEvent/layout, so we dispatch bubbling Events with clientY
// assigned and mock getBoundingClientRect from each row's live DOM index.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', { url: 'https://x.example/overlap/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;

const { topicList } = await import('../src/components.js');

const ROW_H = 40;

// Mock layout: each row's rectangle is derived from its CURRENT DOM index, so
// positions update as rows are reordered (realistic behaviour).
function mockLayout(listEl) {
  for (const row of listEl.querySelectorAll('.topic-row')) {
    row.getBoundingClientRect = function () {
      const idx = [...this.parentNode.children].indexOf(this);
      const top = idx * ROW_H;
      return { top, bottom: top + ROW_H, height: ROW_H, left: 0, right: 200, width: 200, x: 0, y: top };
    };
  }
}

function pointerEvent(type, target, clientY) {
  const e = new dom.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'clientY', { value: clientY });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  target.dispatchEvent(e);
}

function buildList(labels, onReorder) {
  const topics = labels.map((label) => ({ label, icon: '', kind: 'custom' }));
  const listEl = topicList(topics, { onReorder, onMove: () => {}, onRemove: () => {} });
  document.getElementById('app').replaceChildren(listEl);
  mockLayout(listEl);
  return listEl;
}

function orderOf(listEl) {
  return [...listEl.querySelectorAll('.topic-row')].map((r) => r.querySelector('.topic-label').textContent);
}

test('drag moves a row up multiple positions without getting stuck', () => {
  const calls = [];
  const listEl = buildList(['A', 'B', 'C', 'D'], (from, to) => calls.push([from, to]));
  const rows = [...listEl.querySelectorAll('.topic-row')];
  const handleC = rows[2].querySelector('.drag-handle');

  // Start dragging C (index 2).
  pointerEvent('pointerdown', handleC, 100);

  // Move up step by step: just above B, then just above A, then above all.
  pointerEvent('pointermove', handleC, 50); // target slot 1 → before B
  pointerEvent('pointermove', handleC, 30); // target slot 1 (still) → stable
  pointerEvent('pointermove', handleC, 10); // target slot 0 → top
  pointerEvent('pointermove', handleC, 5); // hold at top (no-op, must not throw)

  assert.deepEqual(orderOf(listEl), ['C', 'A', 'B', 'D'], 'row C reached the top via successive moves');

  pointerEvent('pointerup', handleC, 5);
  assert.deepEqual(calls, [[2, 0]], 'onReorder fired once with (fromIndex=2, toIndex=0)');
});

test('drag moves a row down multiple positions', () => {
  const calls = [];
  const listEl = buildList(['A', 'B', 'C', 'D'], (from, to) => calls.push([from, to]));
  const rows = [...listEl.querySelectorAll('.topic-row')];
  const handleA = rows[0].querySelector('.drag-handle');

  pointerEvent('pointerdown', handleA, 20);
  pointerEvent('pointermove', handleA, 130); // below D's midpoint → bottom slot
  pointerEvent('pointermove', handleA, 150); // hold at bottom
  assert.deepEqual(orderOf(listEl), ['B', 'C', 'D', 'A'], 'row A moved to the bottom');

  pointerEvent('pointerup', handleA, 150);
  assert.deepEqual(calls, [[0, 3]], 'onReorder fired once with (fromIndex=0, toIndex=3)');
});

test('a tiny drag that lands back on the origin does not fire onReorder', () => {
  const calls = [];
  const listEl = buildList(['A', 'B', 'C'], (from, to) => calls.push([from, to]));
  const rows = [...listEl.querySelectorAll('.topic-row')];
  const handleB = rows[1].querySelector('.drag-handle');

  pointerEvent('pointerdown', handleB, 60);
  pointerEvent('pointermove', handleB, 61); // essentially unchanged
  pointerEvent('pointerup', handleB, 61);
  assert.deepEqual(calls, [], 'no reorder committed when the row did not move');
  assert.deepEqual(orderOf(listEl), ['A', 'B', 'C']);
});

test('drag works for a middle row landing between two others', () => {
  const calls = [];
  const listEl = buildList(['A', 'B', 'C', 'D'], (from, to) => calls.push([from, to]));
  const rows = [...listEl.querySelectorAll('.topic-row')];
  const handleD = rows[3].querySelector('.drag-handle');

  // Move D up to sit between B and C. others=[A,B,C] with midpoints 20/60/100;
  // a pointer at 80 is below B.mid(60) but above C.mid(100) → slot 2 → before C.
  pointerEvent('pointerdown', handleD, 140);
  pointerEvent('pointermove', handleD, 80);
  pointerEvent('pointerup', handleD, 80);
  assert.deepEqual(orderOf(listEl), ['A', 'B', 'D', 'C'], 'D landed between B and C');
  assert.deepEqual(calls, [[3, 2]], 'onReorder fired with (3, 2)');
});