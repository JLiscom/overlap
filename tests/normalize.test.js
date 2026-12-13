// Unit: normalization. Self-contained — inline fixtures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTopic, topicLabel } from '../src/normalize.js';

test('trims and uppercases (all whitespace is stripped)', () => {
  assert.equal(normalizeTopic('  car repair  '), 'CARREPAIR');
});

test('strips all whitespace so " car  repair " equals "CARREPAIR"', () => {
  assert.equal(normalizeTopic(' car  repair '), 'CARREPAIR');
  assert.equal(normalizeTopic('CARREPAIR'), 'CARREPAIR');
  assert.equal(normalizeTopic(' car  repair '), normalizeTopic('CARREPAIR'));
});

test('strips zero-width and invisible characters (U+200B–U+200D, U+FEFF, U+00A0)', () => {
  assert.equal(normalizeTopic('ca\u200Bre'), 'CARE');
  assert.equal(normalizeTopic('ca\u200C\u200Dre'), 'CARE');
  assert.equal(normalizeTopic('\uFEFFmusic'), 'MUSIC');
  assert.equal(normalizeTopic('car\u00A0repair'), 'CARREPAIR');
});

test('NFKC normalization', () => {
  assert.equal(normalizeTopic('\uFB01tness'), 'FITNESS'); // ﬁ ligature → fi
  // Fullwidth ＭＵＳＩＣ → ASCII MUSIC
  assert.equal(normalizeTopic('\uFF2D\uFF35\uFF33\uFF29\uFF23'), 'MUSIC');
});

test('nullish inputs normalize to empty string', () => {
  assert.equal(normalizeTopic(null), '');
  assert.equal(normalizeTopic(undefined), '');
  assert.equal(normalizeTopic(''), '');
  assert.equal(normalizeTopic('   '), '');
});

test('topicLabel accepts strings and descriptors', () => {
  assert.equal(topicLabel('Music'), 'Music');
  assert.equal(topicLabel({ label: 'Music' }), 'Music');
  assert.equal(topicLabel(null), '');
  assert.equal(topicLabel({}), '');
});