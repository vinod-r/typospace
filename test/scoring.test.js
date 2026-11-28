import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWords, keyPath, keys, makeDictionary, nearestWords, normalize, weightedCost } from '../src/scoring.js';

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

test('two neighboring substitutions cost less than one two-step substitution', () => {
  const adjacent = compareWords('SPACES', 'SLAVES');
  assert.deepEqual(adjacent.changes.map(({ index, path }) => [index, path]), [
    [1, ['P', 'L']],
    [3, ['C', 'V']],
  ]);
  assert.equal(adjacent.cost, 2);
  assert.equal(adjacent.normalized, 2 / 6);
  assert.equal(compareWords('SPACES', 'SPABES').cost, 3);
  assert.deepEqual([0, 1, 2, 3, 4].map(weightedCost), [0, 1, 3, 6, 10]);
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
