export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

export type XlsxCell = string | number | null;

export interface XlsxSheet {
  name: string;
  rows: XlsxCell[][];
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

async function maybeDeflateRaw(
  data: Uint8Array,
  compress: boolean,
): Promise<{ method: number; payload: Uint8Array }> {
  if (!compress || typeof CompressionStream === 'undefined') {
    return { method: 0, payload: data };
  }
  try {
    const compressedStream = new Blob([toArrayBuffer(data)])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const compressedBuf = await new Response(compressedStream).arrayBuffer();
    return { method: 8, payload: new Uint8Array(compressedBuf) };
  } catch {
    return { method: 0, payload: data };
  }
}

export async function createZip(
  entries: readonly ZipEntry[],
  options?: { compress?: boolean },
): Promise<Uint8Array> {
  const compress = options?.compress ?? true;
  const encoder = new TextEncoder();

  interface PreparedEntry {
    nameBytes: Uint8Array;
    crc: number;
    method: number;
    payload: Uint8Array;
    uncompressedSize: number;
    localOffset: number;
  }

  const prepared: PreparedEntry[] = [];
  let localTotalSize = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const { method, payload } = await maybeDeflateRaw(entry.data, compress);
    prepared.push({
      nameBytes,
      crc,
      method,
      payload,
      uncompressedSize: entry.data.byteLength,
      localOffset: localTotalSize,
    });
    localTotalSize += 30 + nameBytes.byteLength + payload.byteLength;
  }

  let cdSize = 0;
  for (const item of prepared) {
    cdSize += 46 + item.nameBytes.byteLength;
  }
  const totalSize = localTotalSize + cdSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  let offset = 0;
  for (const item of prepared) {
    // Local File Header
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(offset + 8, item.method, true);
    view.setUint16(offset + 10, 0, true); // mod time
    view.setUint16(offset + 12, 0x0021, true); // mod date (1980-01-01)
    view.setUint32(offset + 14, item.crc, true);
    view.setUint32(offset + 18, item.payload.byteLength, true);
    view.setUint32(offset + 22, item.uncompressedSize, true);
    view.setUint16(offset + 26, item.nameBytes.byteLength, true);
    view.setUint16(offset + 28, 0, true);
    out.set(item.nameBytes, offset + 30);
    offset += 30 + item.nameBytes.byteLength;
    out.set(item.payload, offset);
    offset += item.payload.byteLength;
  }

  const cdOffset = offset;
  for (const item of prepared) {
    // Central Directory File Header
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 20, true);
    view.setUint16(offset + 8, 0x0800, true);
    view.setUint16(offset + 10, item.method, true);
    view.setUint16(offset + 12, 0, true);
    view.setUint16(offset + 14, 0x0021, true);
    view.setUint32(offset + 16, item.crc, true);
    view.setUint32(offset + 20, item.payload.byteLength, true);
    view.setUint32(offset + 24, item.uncompressedSize, true);
    view.setUint16(offset + 28, item.nameBytes.byteLength, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, item.localOffset, true);
    out.set(item.nameBytes, offset + 46);
    offset += 46 + item.nameBytes.byteLength;
  }

  // End of Central Directory Record
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, cdSize, true);
  view.setUint32(offset + 16, cdOffset, true);
  view.setUint16(offset + 20, 0, true);

  return out;
}

export function columnLetter(index: number): string {
  let n = Math.max(0, Math.trunc(index));
  let result = '';
  while (true) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return result;
}

export function escapeXml(raw: string): string {
  // Strip XML 1.0 invalid control characters before escaping markup entities
  const valid = raw.replace(
    /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
    '',
  );
  return valid
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(raw: string, index: number, used: Set<string>): string {
  const cleaned = raw.replace(/[\[\]:*?\/\\]/g, '').trim().slice(0, 31) || `Sheet${index + 1}`;
  let candidate = cleaned;
  let suffix = 2;
  while (used.has(candidate)) {
    const tag = `_${suffix}`;
    candidate = cleaned.slice(0, 31 - tag.length) + tag;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

function buildWorksheetXml(rows: readonly (readonly XlsxCell[])[]): string {
  const rowXml: string[] = [];
  for (let r = 0; r < rows.length; r += 1) {
    const rowNum = r + 1;
    const isHeader = r === 0;
    const styleAttr = isHeader ? ' s="1"' : '';
    const cellsXml: string[] = [];
    const row = rows[r];
    for (let c = 0; c < row.length; c += 1) {
      const val = row[c];
      if (val === null || val === undefined) continue;
      const ref = `${columnLetter(c)}${rowNum}`;
      if (typeof val === 'number') {
        if (Number.isFinite(val)) {
          cellsXml.push(`<c r="${ref}"${styleAttr}><v>${val}</v></c>`);
        } else {
          cellsXml.push(`<c r="${ref}"${styleAttr} t="inlineStr"><is><t></t></is></c>`);
        }
      } else {
        cellsXml.push(
          `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`,
        );
      }
    }
    rowXml.push(`<row r="${rowNum}">${cellsXml.join('')}</row>`);
  }

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews>` +
    `<sheetData>${rowXml.join('')}</sheetData>` +
    `</worksheet>`
  );
}

export async function buildXlsx(
  sheets: readonly XlsxSheet[],
  options?: { compress?: boolean },
): Promise<Uint8Array> {
  const effectiveSheets =
    sheets.length > 0 ? sheets : [{ name: 'گزارش', rows: [['بدون داده']] }];
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();

  const sheetMeta = effectiveSheets.map((s, idx) => ({
    name: sanitizeSheetName(s.name, idx, usedNames),
    id: idx + 1,
    rId: `rId${idx + 1}`,
    path: `xl/worksheets/sheet${idx + 1}.xml`,
    rows: s.rows,
  }));

  const sheetOverrides = sheetMeta
    .map(
      (s) =>
        `<Override PartName="/${s.path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    sheetOverrides +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookSheetsXml = sheetMeta
    .map(
      (s) => `<sheet name="${escapeXml(s.name)}" sheetId="${s.id}" r:id="${s.rId}"/>`,
    )
    .join('');

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${workbookSheetsXml}</sheets>` +
    `</workbook>`;

  const styleRelId = `rId${sheetMeta.length + 1}`;
  const workbookRelsEntries =
    sheetMeta
      .map(
        (s) =>
          `<Relationship Id="${s.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.id}.xml"/>`,
      )
      .join('') +
    `<Relationship Id="${styleRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    workbookRelsEntries +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2">` +
    `<font><sz val="11"/><name val="Tahoma"/></font>` +
    `<font><b/><sz val="11"/><name val="Tahoma"/></font>` +
    `</fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
    `</cellXfs>` +
    `</styleSheet>`;

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    ...sheetMeta.map((s) => ({
      name: s.path,
      data: encoder.encode(buildWorksheetXml(s.rows)),
    })),
  ];

  return createZip(entries, options);
}
