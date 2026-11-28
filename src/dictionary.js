import { makeDictionary } from './scoring';
import slang from './slang.txt?raw';

const lists = import.meta.glob(
  '../node_modules/wordlist-english/{english,american,australian,british,canadian}-words-{10,20,35,40,50,55,60}.json',
  { eager: true, import: 'default' },
);

export default makeDictionary([
  ...Object.values(lists).map((list) => list.join('\n')),
  slang,
].join('\n'));
