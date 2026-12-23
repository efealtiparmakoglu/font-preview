# font-preview

TypeScript helpers for a font preview. The library detects TTF, OTF, WOFF and WOFF2 signatures. It reads family names, weight and units per em from uncompressed TTF and OTF files.

With Node 22.18 or later, run this from the repository root with a local font named `sample.ttf`.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs'
import { detectFormat, parseSfnt } from './src/core.ts'

const bytes = readFileSync('sample.ttf')
console.log(detectFormat(bytes), parseSfnt(bytes))
JS
```

`parseSfnt` returns null for compressed fonts. The other helpers supply Unicode ranges for sample text and generate CSS for a font face. This repository contains the parsing library and tests only.

Run `npm test` to check the library.
