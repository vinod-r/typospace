import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'dictionary-license',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'dictionary-license.txt',
          source: readFileSync(new URL('./node_modules/wordlist-english/Copyright', import.meta.url)),
        });
      },
    },
  ],
});
