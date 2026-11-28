import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWords, keys, keyTap, makeDictionary, nearestWords, normalize } from '../src/scoring.js';

test('tap weights are symmetric and decrease with distance to the key face', () => {
  for (const { letter: from } of keys) {
    assert.equal(keyTap(from, from).likelihood, 1);
    for (const { letter: to } of keys) {
      assert.deepEqual(keyTap(from, to), keyTap(to, from));
    }
  }

  const horizontal = keyTap('A', 'S');
  const diagonal = keyTap('A', 'W');
  const twoAcross = keyTap('A', 'D');
  assert.equal(horizontal.distance.toFixed(2), '0.56');
  assert.ok(horizontal.likelihood > diagonal.likelihood);
  assert.ok(diagonal.likelihood > twoAcross.likelihood);
});

test('the bottom of F makes FAT nearly as plausible as VAT for a tap on C', () => {
  const vat = compareWords('CAT', 'VAT');
  const fat = compareWords('CAT', 'FAT');
  assert.equal(vat.changes[0].distance.toFixed(2), '0.56');
  assert.equal(fat.changes[0].distance.toFixed(2), '0.73');
  assert.ok(vat.likelihood > fat.likelihood);
  assert.ok(vat.likelihood - fat.likelihood < 0.10);
});

test('a candidate combines the tap weights for its individual positions', () => {
  const pair = compareWords('SPACES', 'SLAVES');
  assert.deepEqual(pair.changes.map(({ index, from, to }) => [index, from, to]), [
    [1, 'P', 'L'],
    [3, 'C', 'V'],
  ]);
  const product = keyTap('P', 'L').likelihood * keyTap('C', 'V').likelihood;
  assert.ok(Math.abs(pair.likelihood - product) < 1e-12);

  const dictionary = makeDictionary('spares\nslaves');
  assert.deepEqual(nearestWords('SPACES', dictionary), [
    { word: 'SLAVES', likelihood: pair.likelihood },
    { word: 'SPARES', likelihood: compareWords('SPACES', 'SPARES').likelihood },
  ]);
});

test('every candidate key must reach the tap bubble', () => {
  assert.equal(keyTap('Q', 'T').distance.toFixed(2), '3.56');
  assert.ok(keyTap('Q', 'T').likelihood > 0);
  assert.equal(keyTap('Q', 'Y').likelihood, null);

  const dictionary = makeDictionary('slaves\nspices\nslices\noligarchs');
  assert.deepEqual(nearestWords('SPACES', dictionary).map(({ word }) => word), ['SLAVES']);
  assert.deepEqual(nearestWords('OLIGARCHY', dictionary).map(({ word }) => word), ['OLIGARCHS']);
  assert.ok(compareWords('OLIGARCHY', 'OLIGARCHS').likelihood < 0.01);
});

test('manual comparisons explain out-of-range taps without assigning a likelihood', () => {
  const pair = compareWords('SPACES', 'SPICES');
  assert.ok(pair.changes[0].distance > 6);
  assert.equal(pair.changes[0].likelihood, null);
  assert.equal(pair.likelihood, null);

  const mixed = compareWords('SPACES', 'SLICES');
  assert.deepEqual(mixed.changes.map(({ likelihood }) => likelihood), [keyTap('P', 'L').likelihood, null]);
  assert.equal(mixed.likelihood, null);
});

test('comparisons accept equal letter counts and score exact matches at one', () => {
  assert.equal(normalize('  sPaCeS '), 'SPACES');
  assert.equal(normalize('space-ship'), '');
  assert.equal(compareWords('SPACES', 'SPACE'), null);
  assert.equal(compareWords('', 'SPACE'), null);
  assert.deepEqual(compareWords('SPACES', 'SPACES'), { likelihood: 1, changes: [] });
});

test('neighbors are unique and same-length, with alphabetical ties', () => {
  const dictionary = makeDictionary('slaves\nspades\nspaced\nSLAVES\nspaces\nspace\nsp4ces\n');
  assert.deepEqual(nearestWords('SPACES', dictionary).map(({ word }) => word), ['SPACED', 'SPADES', 'SLAVES']);
  assert.deepEqual(nearestWords('SPACES', dictionary, 1).map(({ word }) => word), ['SPACED']);
});
