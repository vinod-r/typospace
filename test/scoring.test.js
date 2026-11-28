import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWords, keyPath, keys, makeDictionary, nearestWords, normalize } from '../src/scoring.js';

test('the mobile keyboard is connected and distances are symmetric', () => {
  for (const { letter: from } of keys) {
    for (const { letter: to } of keys) {
      const path = keyPath(from, to);
      assert.equal(path[0], from);
      assert.equal(path.at(-1), to);
      assert.equal(path.length, keyPath(to, from).length);
    }
  }
  assert.deepEqual(keyPath('P', 'L'), ['P', 'L']);
  assert.deepEqual(keyPath('C', 'V'), ['C', 'V']);
});

test('distance adds a small surcharge to each changed letter', () => {
  const adjacent = compareWords('SPACES', 'SLAVES');
  assert.deepEqual(adjacent.changes.map(({ index, path }) => [index, path]), [
    [1, ['P', 'L']],
    [3, ['C', 'V']],
  ]);
  assert.equal(adjacent.cost, 2);
  assert.equal(adjacent.normalized, 2 / 6);
  const twoSteps = compareWords('SPACES', 'SPARES');
  assert.equal(twoSteps.changes[0].steps, 2);
  assert.equal(twoSteps.cost, 1.17);
  assert.ok(twoSteps.cost < adjacent.cost);
});

test('OLIGARCHY and OLIGARCHS differ at one of nine letters despite the four-step path', () => {
  const pair = compareWords('OLIGARCHY', 'OLIGARCHS');
  assert.equal(pair.changes.length, 1);
  assert.equal(pair.changes[0].steps, 4);
  assert.equal(pair.cost, 1.3);
  assert.equal(pair.normalized.toFixed(2), '0.14');
  assert.equal(compareWords('OLIGARCHS', 'OLIGARCHY').cost, pair.cost);
  assert.ok(pair.normalized < compareWords('HAY', 'HAS').normalized);
});

test('one eligible two-step substitution ranks ahead of two adjacent substitutions', () => {
  const dictionary = makeDictionary('slaves\nspares');
  assert.deepEqual(nearestWords('SPACES', dictionary), [
    { word: 'SPARES', cost: 1.17 },
    { word: 'SLAVES', cost: 2 },
  ]);
});

test('suggestions exclude any substitution outside the radius', () => {
  const dictionary = makeDictionary('slaves\nspices\nspares\nslices\noligarchs');
  assert.deepEqual(nearestWords('SPACES', dictionary), [
    { word: 'SPARES', cost: 1.17 },
    { word: 'SLAVES', cost: 2 },
  ]);
  assert.deepEqual(nearestWords('OLIGARCHY', dictionary), [{ word: 'OLIGARCHS', cost: 1.3 }]);
});

test('direct comparisons report out-of-range steps and withhold a total', () => {
  const pair = compareWords('SPACES', 'SPICES');
  assert.equal(pair.changes[0].steps, 7);
  assert.equal(pair.changes[0].cost, null);
  assert.equal(pair.cost, null);
  assert.equal(pair.normalized, null);

  const mixed = compareWords('SPACES', 'SLICES');
  assert.deepEqual(mixed.changes.map(({ cost }) => cost), [1, null]);
  assert.equal(mixed.cost, null);
});

test('comparison accepts equal letter counts and reports exact matches', () => {
  assert.equal(normalize('  sPaCeS '), 'SPACES');
  assert.equal(normalize('space-ship'), '');
  assert.equal(compareWords('SPACES', 'SPACE'), null);
  assert.equal(compareWords('', 'SPACE'), null);
  assert.deepEqual(compareWords('SPACES', 'SPACES'), { cost: 0, normalized: 0, changes: [] });
});

test('neighbors are unique, the same length, and ranked by cost then spelling', () => {
  const dictionary = makeDictionary('slaves\nspades\nspaced\nSLAVES\nspaces\nspace\nsp4ces\n');
  assert.deepEqual(nearestWords('SPACES', dictionary), [
    { word: 'SPACED', cost: 1 },
    { word: 'SPADES', cost: 1 },
    { word: 'SLAVES', cost: 2 },
  ]);
  assert.deepEqual(nearestWords('SPACES', dictionary, 1), [{ word: 'SPACED', cost: 1 }]);
});
