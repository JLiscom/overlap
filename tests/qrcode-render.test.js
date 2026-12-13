// Unit: QR renderer. Self-contained — injected fake factory + color constants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQrRenderer } from '../src/services/qrRenderer.js';
import { QR_COLORS } from '../src/constants.js';

// Inline fake factory mimicking qrcode-generator's surface.
function makeFakeFactory(options = {}) {
  const calls = [];
  return {
    calls,
    factory(typeNumber, errorCorrectionLevel) {
      calls.push(['init', typeNumber, errorCorrectionLevel]);
      return {
        addData(data) {
          calls.push(['addData', data]);
          if (options.overflowOnAdd) throw new Error('code length overflow');
        },
        make() {
          calls.push(['make']);
          if (options.overflowOnMake) throw new Error('code length overflow');
        },
        createSvgTag(opts) {
          calls.push(['createSvgTag', opts]);
          return '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100%" height="100%" fill="white" cx="0" cy="0"/><path d="M0,0l4,0" stroke="transparent" fill="black"/></svg>';
        },
      };
    },
  };
}

test('injected factory is used with auto type number and configured ECL', () => {
  const fake = makeFakeFactory();
  const renderer = createQrRenderer({ factory: fake.factory, errorCorrectionLevel: 'Q' });
  renderer.render('hello', QR_COLORS.event);
  assert.deepEqual(fake.calls[0], ['init', 0, 'Q']);
  assert.deepEqual(fake.calls[1], ['addData', 'hello']);
  assert.equal(fake.calls[2][0], 'make');
  assert.equal(fake.calls[3][0], 'createSvgTag');
});

test('event QR renders black', () => {
  const fake = makeFakeFactory();
  const renderer = createQrRenderer({ factory: fake.factory });
  const svg = renderer.render('text', QR_COLORS.event);
  assert.ok(svg.includes(`fill="${QR_COLORS.event}"`));
  assert.ok(!svg.includes('fill="black"'));
});

test('match QR renders green', () => {
  const fake = makeFakeFactory();
  const renderer = createQrRenderer({ factory: fake.factory });
  const svg = renderer.render('text', QR_COLORS.match);
  assert.ok(svg.includes(`fill="${QR_COLORS.match}"`));
  assert.ok(!svg.includes('fill="black"'));
});

test('transfer QR renders red', () => {
  const fake = makeFakeFactory();
  const renderer = createQrRenderer({ factory: fake.factory });
  const svg = renderer.render('text', QR_COLORS.transfer);
  assert.ok(svg.includes(`fill="${QR_COLORS.transfer}"`));
  assert.ok(!svg.includes('fill="black"'));
});

test('match QR with a name renders yellow', () => {
  const fake = makeFakeFactory();
  const renderer = createQrRenderer({ factory: fake.factory });
  const svg = renderer.render('text', QR_COLORS.matchWithName);
  assert.ok(svg.includes(`fill="${QR_COLORS.matchWithName}"`));
  assert.ok(!svg.includes('fill="black"'));
});

test('the QR colors are all distinct', () => {
  const distinct = new Set(Object.values(QR_COLORS));
  assert.equal(distinct.size, 4);
  assert.equal(QR_COLORS.event, '#000000');
  assert.notEqual(QR_COLORS.match, QR_COLORS.matchWithName);
});

test('white background rect is preserved', () => {
  const fake = makeFakeFactory();
  const renderer = createQrRenderer({ factory: fake.factory });
  const svg = renderer.render('text', QR_COLORS.match);
  assert.ok(svg.includes('fill="white"'));
});

test('oversized payload degrades gracefully (renderOrNull → null)', () => {
  const fake = makeFakeFactory({ overflowOnAdd: true });
  const renderer = createQrRenderer({ factory: fake.factory });
  assert.equal(renderer.renderOrNull('huge', QR_COLORS.match), null);
  assert.throws(() => renderer.render('huge', QR_COLORS.match));
});

test('real vendored generator produces a recolorable SVG', async () => {
  const { qrcode } = await import('../vendor/qrcode-generator.js');
  const renderer = createQrRenderer({ factory: qrcode });
  const svg = renderer.render('https://user.github.io/overlap/#i=eyJrIjoidmx1cyJ9', QR_COLORS.match);
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes(`fill="${QR_COLORS.match}"`));
  assert.ok(!svg.includes('fill="black"'));
  assert.ok(svg.includes('<path'));
});