import { promisify } from "node:util";
import { brotliCompress, brotliDecompressSync, constants } from "node:zlib";

const compress = promisify(brotliCompress);

export interface VerticalMetrics {
  ascent: number;
  descent: number;
}

interface Table {
  offset: number;
  length: number;
}

interface Woff2 {
  tables: Map<string, Table>;
  dataStart: number;
  data: Buffer;
}

const SIGNATURE = "wOF2";
const HEADER_BYTES = 48;
const AT = { signature: 0, fileLength: 8, tableCount: 12, compressedLength: 20, metadataOffset: 28, privateOffset: 40 };
const HHEA = { ascender: 4, descender: 6 };
const OS2 = { winAscent: 74, winDescent: 76 };

const KNOWN_TAGS = [
  "cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep", "CFF ", "VORG", "EBDT",
  "EBLC", "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB", "EBSC", "JSTF", "MATH",
  "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt", "avar", "bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar",
  "gvar", "hsty", "just", "lcar", "mort", "morx", "opbd", "prop", "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill",
];
const OWN_TAG = 63;
const OUTLINE_TAGS = ["glyf", "loca"];
const OUTLINES_AS_IS = 3;

function readWoff2(file: Buffer): Woff2 {
  if (file.toString("latin1", AT.signature, AT.signature + 4) !== SIGNATURE) throw new Error("WOFF2のファイルではありません");
  let position = HEADER_BYTES;
  const readBase128 = () => {
    let value = 0;
    for (;;) {
      const byte = file.readUInt8(position++);
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
  };
  const tables = new Map<string, Table>();
  let offset = 0;
  for (let index = 0; index < file.readUInt16BE(AT.tableCount); index++) {
    const flags = file.readUInt8(position++);
    let tag = KNOWN_TAGS[flags & 0x3f];
    if ((flags & 0x3f) === OWN_TAG) {
      tag = file.toString("latin1", position, position + 4);
      position += 4;
    }
    const version = flags >> 6;
    const originalLength = readBase128();
    const transformed = OUTLINE_TAGS.includes(tag) ? version !== OUTLINES_AS_IS : version !== 0;
    const length = transformed ? readBase128() : originalLength;
    tables.set(tag, { offset, length });
    offset += length;
  }
  const data = brotliDecompressSync(file.subarray(position, position + file.readUInt32BE(AT.compressedLength)));
  if (data.length !== offset) throw new Error("WOFF2の表の長さが、中身の長さと合いません");
  return { tables, dataStart: position, data };
}

export function woff2Data(file: Buffer): Buffer {
  return readWoff2(file).data;
}

function tableOffset({ tables }: Woff2, tag: string): number {
  const table = tables.get(tag);
  if (!table) throw new Error(`WOFF2に${tag}の表がありません`);
  return table.offset;
}

export function woff2Metrics(file: Buffer): VerticalMetrics & { win: VerticalMetrics } {
  const font = readWoff2(file);
  const hhea = tableOffset(font, "hhea");
  const os2 = tableOffset(font, "OS/2");
  return {
    ascent: font.data.readInt16BE(hhea + HHEA.ascender),
    descent: -font.data.readInt16BE(hhea + HHEA.descender),
    win: { ascent: font.data.readUInt16BE(os2 + OS2.winAscent), descent: font.data.readUInt16BE(os2 + OS2.winDescent) },
  };
}

export async function withWoff2Metrics(file: Buffer, { ascent, descent }: VerticalMetrics): Promise<Buffer> {
  const font = readWoff2(file);
  if (file.readUInt32BE(AT.metadataOffset) || file.readUInt32BE(AT.privateOffset)) throw new Error("付属データのあるWOFF2は書き換えられません");
  const hhea = tableOffset(font, "hhea");
  const os2 = tableOffset(font, "OS/2");
  font.data.writeInt16BE(ascent, hhea + HHEA.ascender);
  font.data.writeInt16BE(-descent, hhea + HHEA.descender);
  font.data.writeUInt16BE(ascent, os2 + OS2.winAscent);
  font.data.writeUInt16BE(descent, os2 + OS2.winDescent);
  const compressed = await compress(font.data, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
      [constants.BROTLI_PARAM_SIZE_HINT]: font.data.length,
    },
  });
  const padding = Buffer.alloc((4 - ((font.dataStart + compressed.length) % 4)) % 4);
  const out = Buffer.concat([file.subarray(0, font.dataStart), compressed, padding]);
  out.writeUInt32BE(out.length, AT.fileLength);
  out.writeUInt32BE(compressed.length, AT.compressedLength);
  return out;
}
