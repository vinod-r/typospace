# Typospace

Explore the words one slip away on a phone keyboard. Enter a starting word to see its ten closest dictionary neighbors. The comparison follows the closest match while the second field is empty. Type a second word to choose your own comparison. The latest letter you type becomes active on the keyboard, and shared letters light up green. Select a changed letter to see how well it fits inside the tap bubble.

## Develop locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run build
```

The production site is generated in `dist/`. For GitHub Pages, select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**. The Pages workflow tests, builds, and deploys the app on pushes to `main`. You can also run it manually from the **Actions** tab after changing the Pages source. The build uses relative asset paths and runs entirely in the browser.

## How tap likelihood works

Typospace treats each typed letter as a tap at the center of its key on the mobile QWERTY layout. It measures the straight-line distance from the tap to the nearest point of each candidate key’s rectangular face, in horizontal key-center spacings. Within a radius of four spacings, a key at distance _d_ gets a Gaussian weight of _exp(−d² / 2)_. A key whose entire face lies beyond that radius is ineligible.

The dictionary supplies the candidate letter combinations. Typospace ranks same-length words by the product of their per-letter weights, with alphabetical order for ties. In code, summing squared distances gives the same ordering as multiplying the weights. A perfectly centered word scores 100% relative likelihood. That percentage is a model score derived from key geometry. The keyboard uses the same weights for key heights.

**CAT → VAT** scores 85.7% and **CAT → FAT** scores 76.35%. The tap on **C** is 0.56 spacings from the face of **V** and 0.73 from the face of **F**. **SPACES → SLAVES** combines the two nearby key substitutions for a score of 65.33%. **SPACES → SPICES** falls outside the radius because the face of **I** is 6.10 spacings from the tap on **A**.

Suggestions use the general, American, Australian, British, and Canadian [SCOWL](https://wordlist.aspell.net/) lists through size 60 from [wordlist-english](https://github.com/jacksonrayhamilton/wordlist-english). The build ships the SCOWL copyright notice. [src/slang.txt](src/slang.txt) adds selected modern English slang and internet vocabulary, including the attested forms [rizz](https://www.merriam-webster.com/dictionary/rizz), [delulu](https://dictionary.cambridge.org/dictionary/english/delulu), and [skibidi](https://dictionary.cambridge.org/dictionary/english/skibidi).
