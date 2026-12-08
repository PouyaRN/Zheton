import { describe, expect, it } from 'vitest';
import { buildXlsx, columnLetter, crc32 } from '../src/platform/xlsxWriter';

describe('Zero-Dependency OOXML (.xlsx) & ZIP Writer', () => {
  it('computes IEEE 802.3 CRC-32 and spreadsheet column letters accurately', () => {
    const vector = new TextEncoder().encode('123456789');
    expect(crc32(vector)).toBe(0xcbf43926);

    expect(columnLetter(0)).toBe('A');
    expect(columnLetter(25)).toBe('Z');
    expect(columnLetter(26)).toBe('AA');
    expect(columnLetter(701)).toBe('ZZ');
    expect(columnLetter(702)).toBe('AAA');
  });

  it('builds uncompressed valid ZIP/XLSX with RTL sheet view, bold headers, and escaped XML', async () => {
    const bytes = await buildXlsx(
      [
        {
          name: 'تراکنش‌ها:۱۴۰۵',
          rows: [
            ['شرح & نوع', 'مبلغ'],
            ['خرید <نان>', 125_000],
            ['ردیف خالی', null],
          ],
        },
      ],
      { compress: false },
    );

    // Local file header magic PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // End of Central Directory signature PK\x05\x06 near end
    const eocdOffset = bytes.byteLength - 22;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);

    const decodedText = new TextDecoder().decode(bytes);
    expect(decodedText).toContain('rightToLeft="1"');
    expect(decodedText).toContain('&amp;');
    expect(decodedText).toContain('&lt;');
    expect(decodedText).toContain('t="inlineStr"');
    expect(decodedText).toContain('تراکنش‌ها۱۴۰۵');
  });

  it('compresses entries with deflate-raw when compress is enabled', async () => {
    const rawBytes = await buildXlsx(
      [{ name: 'گزارش', rows: [['ستون', 'مقدار'], ['آیتم', 42]] }],
      { compress: false },
    );
    const compressedBytes = await buildXlsx(
      [{ name: 'گزارش', rows: [['ستون', 'مقدار'], ['آیتم', 42]] }],
      { compress: true },
    );

    const view = new DataView(
      compressedBytes.buffer,
      compressedBytes.byteOffset,
      compressedBytes.byteLength,
    );
    const method = view.getUint16(8, true);
    expect(method).toBe(8);

    const compSize = view.getUint32(18, true);
    const nameLen = view.getUint16(26, true);
    const extraLen = view.getUint16(28, true);
    const payloadStart = 30 + nameLen + extraLen;
    const payload = compressedBytes.slice(payloadStart, payloadStart + compSize);

    const rawView = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
    const rawSize = rawView.getUint32(22, true);
    const rawNameLen = rawView.getUint16(26, true);
    const rawExtraLen = rawView.getUint16(28, true);
    const expectedXml = new TextDecoder().decode(
      rawBytes.slice(30 + rawNameLen + rawExtraLen, 30 + rawNameLen + rawExtraLen + rawSize),
    );

    const inflatedBuf = await new Response(
      new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
    ).arrayBuffer();
    const inflatedXml = new TextDecoder().decode(inflatedBuf);
    expect(inflatedXml).toBe(expectedXml);
  });
});
