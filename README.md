# font-preview

Local font file previewer — load TTF/OTF/WOFF, inspect the SFNT
header (units per em, weight class, family name), browse glyph ranges
including Turkish letters, and compare side-by-side. Single-file
offline HTML, zero npm dependencies.

```text
$ npm test          # 5 core tests (Node)
$ npm run build     # -> dist/index.html
```

## What it parses

- **Container detection** — `0x00010000` (TTF), `OTTO` (CFF/OTF),
  `wOFF`, `wOF2` from the first four bytes.
- **SFNT tables** — table count, `head` (units per em), `OS/2`
  (weight class), `name` (family, nameID 1; Windows UTF-16 preferred,
  Mac Roman fallback) with bounds guards against corrupt files.
- **Glyph ranges** — Basic Latin, Latin-1, Latin Extended-A plus a
  Turkish highlights band (ğ, ş, ı, İ…).
- **@font-face synthesis** — with format hints (`truetype`,
  `opentype`, `woff`) and url escaping.

WOFF2 is detected but rejected with a clear note: it needs Brotli
decompression, which would break the zero-dependency rule.

## Development

```console
$ npm test
$ npm run build
```

## License

MIT — see [LICENSE](LICENSE).
