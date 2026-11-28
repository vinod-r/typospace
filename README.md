# Typospace

Explore the words one slip away on a phone keyboard. Enter a starting word to see its ten closest dictionary neighbors. The comparison follows the closest match while the second field is empty. Type a second word to choose your own comparison. The latest letter you type becomes active on the keyboard, and shared letters light up green. Select a changed letter to trace its shortest route through the keyboard.

## Develop locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run build
```

The production site is generated in `dist/`. For GitHub Pages, select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**. The Pages workflow tests, builds, and deploys the app on pushes to `main`. You can also run it manually from the **Actions** tab after changing the Pages source. The build uses relative asset paths and runs entirely in the browser.

## How distance works

V1 compares strings of equal length using A–Z on a staggered mobile QWERTY keyboard. Horizontal neighbors and the nearest keys in the next row are joined in a graph. Suggestions require every substitution to be within four key steps. Manual comparisons show which letters fall outside that radius. Each eligible substitution costs 1 for an adjacent key, with a distance surcharge of _0.5 × (d − 1) / (d + 1)_ rounded to the nearest hundredth for a shortest path of _d_ steps. The total ranks same-length suggestions, with alphabetical order for ties. Cost per letter divides the total by the word length for context across pairs of different lengths.

**SPACES → SLAVES** costs 2 because **P → L** and **C → V** each cost 1. **SPACES → SPICES** falls outside the radius because **A → I** spans seven steps. **OLIGARCHY → OLIGARCHS** changes one of nine letters and costs 1.30, with four key steps from **Y** to **S**. The 3D view uses key-step distance to set the height around the active letter.

Suggestions use the general, American, Australian, British, and Canadian [SCOWL](https://wordlist.aspell.net/) lists through size 60 from [wordlist-english](https://github.com/jacksonrayhamilton/wordlist-english). The build ships the SCOWL copyright notice. [src/slang.txt](src/slang.txt) adds selected modern English slang and internet vocabulary, including the attested forms [rizz](https://www.merriam-webster.com/dictionary/rizz), [delulu](https://dictionary.cambridge.org/dictionary/english/delulu), and [skibidi](https://dictionary.cambridge.org/dictionary/english/skibidi).
