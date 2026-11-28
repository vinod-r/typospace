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

V1 compares strings of equal length using A–Z on a staggered mobile QWERTY keyboard. Horizontal neighbors and the nearest keys in the next row are joined in a graph. For each changed position, a shortest path of _d_ steps costs _d × (d + 1) / 2_. The total is the sum across positions. Dividing by the number of letters makes scores across separate comparisons easier to interpret. Suggestions use alphabetical order for ties.

For example, **SPACES → SLAVES** costs 2. **P → L** and **C → V** each cost 1. A single two-step substitution costs 3. The 3D view maps the selected source key’s proximity to key height. The heights are derived from the scoring rule and have no measured touch data behind them.

Suggestions use the general, American, Australian, British, and Canadian [SCOWL](https://wordlist.aspell.net/) lists through size 60 from [wordlist-english](https://github.com/jacksonrayhamilton/wordlist-english). The build ships the SCOWL copyright notice. [src/slang.txt](src/slang.txt) adds selected modern English slang and internet vocabulary, including the attested forms [rizz](https://www.merriam-webster.com/dictionary/rizz), [delulu](https://dictionary.cambridge.org/dictionary/english/delulu), and [skibidi](https://dictionary.cambridge.org/dictionary/english/skibidi).
