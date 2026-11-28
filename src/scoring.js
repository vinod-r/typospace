export const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export const typoRadius = 4;
const offsets = [0, 0.5, 1.25];

export const keys = rows.flatMap((row, rowIndex) =>
  Array.from(row, (letter, column) => ({
    letter,
    x: column + offsets[rowIndex] - 4.5,
    y: 1 - rowIndex,
  })),
);

const adjacency = Object.fromEntries(keys.map((key) => [
  key.letter,
  keys.filter((other) => {
    const dx = Math.abs(key.x - other.x);
    const dy = Math.abs(key.y - other.y);
    return (dy === 0 && dx === 1) || (dy === 1 && dx <= 0.75);
  }).map(({ letter }) => letter),
]));

const paths = Object.fromEntries(keys.map(({ letter }) => {
  const found = { [letter]: [letter] };
  const queue = [letter];
  for (const current of queue) {
    for (const neighbor of adjacency[current]) {
      if (found[neighbor]) continue;
      found[neighbor] = [...found[current], neighbor];
      queue.push(neighbor);
    }
  }
  return [letter, found];
}));

export function normalize(word) {
  const cleaned = word.trim();
  return /^[a-z]+$/i.test(cleaned) ? cleaned.toUpperCase() : '';
}

export function keyPath(from, to) {
  return paths[from][to];
}

const costScale = 100;
const substitutionCosts = Object.fromEntries(keys.map(({ letter }) => [
  letter,
  Object.fromEntries(keys.map(({ letter: target }) => {
    const steps = keyPath(letter, target).length - 1;
    if (steps > typoRadius) return [target, null];
    const surcharge = Math.round(50 * (steps - 1) / (steps + 1));
    return [target, steps === 0 ? 0 : costScale + surcharge];
  })),
]));

export function compareWords(first, second) {
  if (!first || !second || first.length !== second.length) return null;

  const changes = [];
  let cost = 0;
  for (let index = 0; index < first.length; index++) {
    const from = first[index];
    const to = second[index];
    if (from === to) continue;
    const path = keyPath(from, to);
    const steps = path.length - 1;
    const weight = substitutionCosts[from][to];
    changes.push({ index, from, to, path, steps, cost: weight === null ? null : weight / costScale });
    cost += weight ?? 0;
  }
  if (changes.some((change) => change.cost === null)) return { changes, cost: null, normalized: null };
  return { changes, cost: cost / costScale, normalized: cost / (costScale * first.length) };
}

export function makeDictionary(text) {
  const byLength = new Map();
  const entries = new Set();
  for (const line of text.split(/\r?\n/)) {
    const word = normalize(line);
    if (!word || entries.has(word)) continue;
    entries.add(word);
    if (!byLength.has(word.length)) byLength.set(word.length, []);
    byLength.get(word.length).push(word);
  }
  return { byLength, entries };
}

export function nearestWords(word, dictionary, limit = 10) {
  if (!word || !dictionary || limit < 1) return [];

  const best = [];
  candidates: for (const candidate of dictionary.byLength.get(word.length) ?? []) {
    if (candidate === word) continue;
    let cost = 0;
    for (let index = 0; index < word.length; index++) {
      const weight = substitutionCosts[word[index]][candidate[index]];
      if (weight === null) continue candidates;
      cost += weight;
    }
    const position = best.findIndex((item) =>
      cost < item.cost || (cost === item.cost && candidate < item.word),
    );
    if (position !== -1) best.splice(position, 0, { word: candidate, cost });
    else if (best.length < limit) best.push({ word: candidate, cost });
    if (best.length > limit) best.pop();
  }
  return best.map(({ word, cost }) => ({ word, cost: cost / costScale }));
}
