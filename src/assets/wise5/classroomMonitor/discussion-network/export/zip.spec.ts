import { toCsv } from './csv';
import { crc32, createZip } from './zip';

const bytes = (text: string) => new TextEncoder().encode(text);

/** Reads the archive back through its central directory, as an unzip tool does. */
function readZip(zip: Uint8Array) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  expect(view.getUint32(end, true)).toEqual(0x06054b50);
  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  let at = view.getUint32(end + 16, true);
  expect(at + size).toEqual(end);
  const entries = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toEqual(0x02014b50);
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const length = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(offset, true)).toEqual(0x04034b50);
    expect(view.getUint32(offset + 14, true)).toEqual(crc);
    expect(view.getUint16(offset + 6, true)).toEqual(flags);
    const localName = view.getUint16(offset + 26, true);
    const start = offset + 30 + localName + view.getUint16(offset + 28, true);
    const data = zip.subarray(start, start + length);
    entries.push({
      name,
      flags,
      method,
      crc,
      data,
      time: view.getUint16(at + 12, true),
      day: view.getUint16(at + 14, true)
    });
    at += 46 + nameLength;
  }
  return entries;
}

describe('createZip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(bytes(''))).toEqual(0);
    expect(crc32(bytes('123456789'))).toEqual(0xcbf43926);
    expect(crc32(bytes('The quick brown fox jumps over the lazy dog'))).toEqual(0x414fa339);
  });

  it('stores each file whole, with its CRC, at the offset the directory gives', () => {
    const files = [
      { name: 'a.csv', data: bytes('x,y\r\n1,2\r\n') },
      { name: 'empty.txt', data: new Uint8Array(0) },
      { name: '學生.json', data: bytes('{"名":"值"}') }
    ];
    const entries = readZip(createZip(files, new Date(2026, 10, 16, 14, 35, 27)));
    expect(entries.map((entry) => entry.name)).toEqual(['a.csv', 'empty.txt', '學生.json']);
    entries.forEach((entry, index) => {
      expect(entry.method).toEqual(0);
      expect(entry.flags & 0x0800).toEqual(0x0800);
      expect(Array.from(entry.data)).toEqual(Array.from(files[index].data));
      expect(entry.crc).toEqual(crc32(files[index].data));
    });
    expect(entries[0].time).toEqual((14 << 11) | (35 << 5) | 13);
    expect(entries[0].day).toEqual((46 << 9) | (11 << 5) | 16);
  });
});

describe('toCsv', () => {
  it('quotes what needs it, leaves empty cells for missing values and ends lines with CRLF', () => {
    const csv = toCsv(
      ['a', 'b', 'c', 'd'],
      [
        ['plain', 'with, comma', 'with "quote"', null],
        [0, -1.5, true, undefined],
        ['two\nlines', '', 'x', 'y']
      ]
    );
    expect(csv).toEqual(
      '\ufeffa,b,c,d\r\nplain,"with, comma","with ""quote""",\r\n0,-1.5,true,\r\n"two\nlines",,x,y\r\n'
    );
  });

  it('keeps a text cell from running as a spreadsheet formula, but not a number', () => {
    const csv = toCsv(['name'], [['=HYPERLINK("x")'], ['+1'], ['-2'], ['@sum'], [-2]]);
    expect(csv.split('\r\n').slice(1, 6)).toEqual([
      `"'=HYPERLINK(""x"")"`,
      "'+1",
      "'-2",
      "'@sum",
      '-2'
    ]);
  });
});
