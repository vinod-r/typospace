export const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export const typoRadius = 4;
export const columnPitch = 0.81;
export const rowPitch = 1.11;
export const keyWidth = 0.72;
export const keyLength = 1.03;
const offsets = [0, 0.5, 1.25];

export const keys = rows.flatMap((row, rowIndex) =>
  Array.from(row, (letter, column) => ({
    letter,
    x: column + offsets[rowIndex] - 4.5,
    y: 1 - rowIndex,
  })),
);

// Keep squared distances in fixed units so symmetric keyboard layouts have stable ties.
const distanceScale = 10_000;
const radiusSquared = typoRadius ** 2 * distanceScale;
const likelihoodFromCost = (cost) => Math.exp(-cost / (2 * distanceScale));

const tapModel = Object.fromEntries(keys.map(({ letter, x, y }) => [
  letter,
  Object.fromEntries(keys.map((target) => {
    // Measure to the nearest point of the rectangular hit area in column-pitch units.
    const dx = Math.max(0, Math.abs(x - target.x) * columnPitch - keyWidth / 2) / columnPitch;
    const dy = Math.max(0, Math.abs(y - target.y) * rowPitch - keyLength / 2) / columnPitch;
    const cost = Math.round((dx ** 2 + dy ** 2) * distanceScale);
    return [target.letter, {
      cost,
      distance: Math.sqrt(cost / distanceScale),
      likelihood: cost <= radiusSquared ? likelihoodFromCost(cost) : null,
    }];
  })),
]));

export function normalize(word) {
  const cleaned = word.trim();
  return /^[a-z]+$/i.test(cleaned) ? cleaned.toUpperCase() : '';
}

export function keyTap(from, to) {
  return tapModel[from][to];
}

export function compareWords(first, second) {
  if (!first || !second || first.length !== second.length) return null;

  const changes = [];
  let cost = 0;
  for (let index = 0; index < first.length; index++) {
    const from = first[index];
    const to = second[index];
    if (from === to) continue;
    const tap = keyTap(from, to);
    changes.push({ index, from, to, distance: tap.distance, likelihood: tap.likelihood });
    cost += tap.cost;
  }
  const outsideRadius = changes.some((change) => change.likelihood === null);
  return { changes, likelihood: outsideRadius ? null : likelihoodFromCost(cost) };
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
      const tap = keyTap(word[index], candidate[index]);
      if (tap.likelihood === null) continue candidates;
      cost += tap.cost;
    }
    const position = best.findIndex((item) =>
      cost < item.cost || (cost === item.cost && candidate < item.word),
    );
    if (position !== -1) best.splice(position, 0, { word: candidate, cost });
    else if (best.length < limit) best.push({ word: candidate, cost });
    if (best.length > limit) best.pop();
  }
  return best.map(({ word, cost }) => ({ word, likelihood: likelihoodFromCost(cost) }));
}
