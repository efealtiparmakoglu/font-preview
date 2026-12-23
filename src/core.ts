/* Pure helpers for the font previewer: SFNT (TTF/OTF) binary parsing,
 * glyph-range generation and font-face CSS synthesis. WOFF2 needs
 * decompression so it is detected and reported as unsupported.
 * All functions are pure — no DOM. */

export interface SfntInfo {
  format: "ttf" | "otf" | "woff" | "woff2" | "unknown";
  numTables: number;
  /** from the 'head' table: units per em, typically 1000 or 2048 */
  unitsPerEm: number | null;
  /** from the 'OS/2' table if present */
  weightClass: number | null;
  familyName: string | null;
}

/** Detect container/format from the first 4 bytes. */
export function detectFormat(bytes: Uint8Array): SfntInfo["format"] {
  if (bytes.length < 4) return "unknown";
  const tag = String.fromCharCode(bytes[0] as number, bytes[1] as number, bytes[2] as number, bytes[3] as number);
  if (tag === "wOFF") return "woff";
  if (tag === "wOF2") return "woff2";
  // SFNT: 0x00010000 (TTF) or 'OTTO' (CFF/OTF)
  if (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) return "ttf";
  if (tag === "OTTO") return "otf";
  return "unknown";
}

/** Parse a subset of the SFNT header + name/head/OS2 tables. */
export function parseSfnt(bytes: Uint8Array): SfntInfo | null {
  const format = detectFormat(bytes);
  if (bytes.length < 12 || (format !== "ttf" && format !== "otf")) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numTables = view.getUint16(4);
  let unitsPerEm: number | null = null;
  let weightClass: number | null = null;
  let familyName: string | null = null;

  if (12 + numTables * 16 > bytes.length) return null;
  for (let i = 0; i < numTables && i < 200; i++) {
    const offset = 12 + i * 16;
    if (offset + 16 > bytes.length) break;
    const tag = String.fromCharCode(
      bytes[offset] as number,
      bytes[offset + 1] as number,
      bytes[offset + 2] as number,
      bytes[offset + 3] as number,
    );
    const tableOffset = view.getUint32(offset + 8);
    const tableLength = view.getUint32(offset + 12);

    if (tableOffset + tableLength > bytes.length) continue;
    if (tag === "head" && tableLength >= 54) {
      unitsPerEm = view.getUint16(tableOffset + 18);
    } else if (tag === "OS/2" && tableLength >= 4) {
      weightClass = view.getUint16(tableOffset + 2);
    } else if (tag === "name" && familyName === null) {
      familyName = readFamilyName(bytes, tableOffset, tableLength);
    }
  }
  return { format, numTables, unitsPerEm, weightClass, familyName };
}

/** Pull family name (nameID 1) preferring Windows UTF-16 records. */
function readFamilyName(bytes: Uint8Array, offset: number, length: number): string | null {
  if (length < 6 || offset + length > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(offset + 2);
  const stringOffset = offset + view.getUint16(offset + 4);
  let fallback: string | null = null;
  for (let i = 0; i < count; i++) {
    const rec = offset + 6 + i * 12;
    if (rec + 12 > offset + length) break;
    const nameId = view.getUint16(rec + 6);
    if (nameId !== 1) continue;
    const platform = view.getUint16(rec);
    const strLen = view.getUint16(rec + 8);
    const strOff = stringOffset + view.getUint16(rec + 10);
    if (strOff + strLen > offset + length) continue; // corrupt: skip record
    if (platform === 3) {
      // windows: UTF-16BE (strLen is in bytes)
      let name = "";
      for (let c = 0; c + 1 < strLen; c += 2) {
        name += String.fromCharCode(view.getUint16(strOff + c));
      }
      return name;
    }
    if (fallback === null && platform === 1) {
      // mac roman
      let name = "";
      for (let c = 0; c < strLen; c++) {
        name += String.fromCharCode(bytes[strOff + c] as number);
      }
      fallback = name;
    }
  }
  return fallback;
}

/** Generate a contiguous glyph/codepoint range list for the preview:
 * basic latin, latin-1 supplement, and the given extras. */
export function previewRanges(): Array<{ label: string; start: number; end: number }> {
  return [
    { label: "Basic Latin", start: 0x20, end: 0x7e },
    { label: "Latin-1 Supplement", start: 0xa0, end: 0xff },
    { label: "Latin Extended-A", start: 0x100, end: 0x17f },
    { label: "Turkish highlights", start: 0xc7, end: 0x0187 },
  ];
}

/** @font-face CSS for a loaded file. */
export function fontFaceCss(family: string, url: string, format: SfntInfo["format"]): string {
  const formatHint = format === "woff2" ? "woff2" : format === "woff" ? "woff" : format === "otf" ? "opentype" : "truetype";
  return `@font-face {
  font-family: "${family}";
  src: url("${url}") format("${formatHint}");
}`;
}

/** Escape a string for CSS url() usage. */
export function cssEscapeUrl(url: string): string {
  return url.replaceAll("(", "\\(").replaceAll(")", "\\)").replaceAll('"', '\\"');
}
