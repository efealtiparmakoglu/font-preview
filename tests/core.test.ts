import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cssEscapeUrl,
  detectFormat,
  fontFaceCss,
  parseSfnt,
  previewRanges,
} from "../src/core.ts";

function minimalTtf(): Uint8Array {
  const numTables = 3;
  const recordArea = 12 + numTables * 16; // 60
  const headOffset = recordArea;          // 60, len 54
  const os2Offset = headOffset + 54;      // 114, len 4
  const nameOffset = os2Offset + 4;       // 118, len 23 (6 hdr + 12 rec + 5 str)
  const nameStringLength = 5;
  const totalLength = nameOffset + 23;

  const total = new Uint8Array(totalLength);
  const view = new DataView(total.buffer);

  view.setUint32(0, 0x00010000); // sfnt 1.0 (bytes 0-3)
  view.setUint16(4, numTables);

  const record = (i: number, tag: string, tableOffset: number, tableLength: number): void => {
    const rec = 12 + i * 16;
    for (let c = 0; c < 4; c++) total[rec + c] = tag.charCodeAt(c);
    view.setUint32(rec + 8, tableOffset);
    view.setUint32(rec + 12, tableLength);
  };
  record(0, "head", headOffset, 54);
  record(1, "OS/2", os2Offset, 4);
  record(2, "name", nameOffset, 23);

  view.setUint16(headOffset + 18, 2048); // unitsPerEm
  view.setUint16(os2Offset + 2, 700);    // weightClass

  // name table: format=0, count=1, stringOffset=6
  view.setUint16(nameOffset + 2, 1);
  view.setUint16(nameOffset + 4, 18);
  // one mac-roman record
  view.setUint16(nameOffset + 6, 1);  // platform
  view.setUint16(nameOffset + 8, 0);  // encoding
  view.setUint16(nameOffset + 10, 0); // language
  view.setUint16(nameOffset + 12, 1); // nameID = family
  view.setUint16(nameOffset + 14, nameStringLength);
  view.setUint16(nameOffset + 16, 0); // string offset
  const name = "Testy";
  for (let i = 0; i < nameStringLength; i++) {
    total[nameOffset + 18 + i] = name.charCodeAt(i);
  }
  return total;
}

test("detectFormat recognizes all containers", () => {
  const ttf = new Uint8Array([0, 1, 0, 0]);
  const otf = [..."OTTO"].map((c) => c.charCodeAt(0));
  const woff = [..."wOFF"].map((c) => c.charCodeAt(0));
  const woff2 = [..."wOF2"].map((c) => c.charCodeAt(0));
  assert.equal(detectFormat(ttf), "ttf");
  assert.equal(detectFormat(new Uint8Array(otf)), "otf");
  assert.equal(detectFormat(new Uint8Array(woff)), "woff");
  assert.equal(detectFormat(new Uint8Array(woff2)), "woff2");
  assert.equal(detectFormat(new Uint8Array([1, 2, 3])), "unknown");
  assert.equal(detectFormat(new Uint8Array(2)), "unknown");
});

test("parseSfnt reads tables from a hand-built TTF", () => {
  const info = parseSfnt(minimalTtf());
  assert.ok(info);
  assert.equal(info.format, "ttf");
  assert.equal(info.numTables, 3);
  assert.equal(info.unitsPerEm, 2048);
  assert.equal(info.weightClass, 700);
  assert.equal(info.familyName, "Testy");
});

test("parseSfnt rejects WOFF2 (needs decompression)", () => {
  const woff2 = new Uint8Array([..."wOF2"].map((c) => c.charCodeAt(0)));
  assert.equal(parseSfnt(woff2), null);
});

test("previewRanges include Turkish letters", () => {
  const ranges = previewRanges();
  const turkish = ranges.find((r) => r.label === "Turkish highlights");
  assert.ok(turkish);
  // ğ U+011F and ş U+015F must fall in one of the ranges
  const covered = ranges.some(
    (r) => (0x11f >= r.start && 0x11f <= r.end) || (0x15f >= r.start && 0x15f <= r.end),
  );
  assert.ok(covered, "ğ/ş must be covered");
});

test("fontFaceCss with url escaping", () => {
  const css = fontFaceCss("Testy", cssEscapeUrl("fonts/my (bold).ttf"), "ttf");
  assert.ok(css.includes('font-family: "Testy"'));
  assert.ok(css.includes('format("truetype")'));
  assert.ok(css.includes("my \\(bold\\).ttf"));
});

test("incomplete font headers return null", () => {
  const bytes = minimalTtf();
  for (let n = 0; n < 60; n++) assert.equal(parseSfnt(bytes.slice(0, n)), null);
  assert.equal(parseSfnt(bytes.slice(0, 119))?.familyName, null);
});

test("compressed web font CSS uses its own format hint", () => {
  assert.match(fontFaceCss("Sample", "sample.woff2", "woff2"), /format\("woff2"\)/);
});
