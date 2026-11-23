import { inflateSync, type ZipOptions, type Zippable, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PACK_LIMITS, type PackLimits } from './files.js';
import { PackReadError } from './issues.js';
import { readPackZip, readZipEntries, stripSingleRootFolder } from './zip.js';

const encoder = new TextEncoder();
const text = (s: string) => encoder.encode(s);
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3);
const DECK = text('schema: deck/1\nid: test\n');

function zip(files: Zippable, opts: ZipOptions = {}): Uint8Array {
  return zipSync(files, { mtime: new Date(2020, 0, 1), ...opts });
}

function readError(bytes: Uint8Array, limits?: Partial<PackLimits>): PackReadError {
  try {
    readPackZip(bytes, limits);
  } catch (err) {
    if (err instanceof PackReadError) return err;
    throw err;
  }
  throw new Error('expected readPackZip to throw a PackReadError');
}

const codes = (bytes: Uint8Array, limits?: Partial<PackLimits>) =>
  readError(bytes, limits).issues.map((i) => i.code);

// Central directory and local header field offsets (APPNOTE 4.3.12, 4.3.7).
const CD = { flags: 8, method: 10, crc: 16, compressed: 20, size: 24, local: 42, name: 46 };
const LOCAL = { method: 8, name: 30 };

/** Copy `z` and edit entry `index` in place (zipSync writes no archive comment). */
function patch(
  z: Uint8Array,
  index: number,
  edit: (v: DataView, cd: number, local: number, eocd: number) => void,
): Uint8Array {
  const out = z.slice();
  const v = new DataView(out.buffer);
  const eocd = out.length - 22;
  let cd = v.getUint32(eocd + 16, true);
  for (let i = 0; i < index; i++) {
    cd += 46 + v.getUint16(cd + 28, true) + v.getUint16(cd + 30, true) + v.getUint16(cd + 32, true);
  }
  edit(v, cd, v.getUint32(cd + CD.local, true), eocd);
  return out;
}

/**
 * A valid raw deflate stream of 1 + 258 * matches zero bytes, about 1032:1: one dynamic block where
 * length 258 and distance 1 both have 1-bit codes, so every match is two zero bits.
 */
function deflateBomb(matches: number): Uint8Array {
  const out = new Uint8Array(64 + Math.ceil(matches / 4));
  let bit = 0;
  const put = (value: number, bits: number) => {
    for (let i = 0; i < bits; i++, bit++) {
      if ((value >> i) & 1) out[bit >> 3] = (out[bit >> 3] ?? 0) | (1 << (bit & 7));
    }
  };
  const code = (bits: string) => {
    for (const b of bits) put(b === '1' ? 1 : 0, 1);
  };
  put(1, 1); // BFINAL
  put(2, 2); // dynamic Huffman
  put(29, 5); // 286 literal/length codes
  put(0, 5); // 1 distance code
  put(14, 4); // 18 code-length codes, in the order 16 17 18 0 8 7 9 6 10 5 11 4 12 3 13 2 14 1
  for (const len of [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2]) put(len, 3);
  // Code-length codes: 18 -> 0, 1 -> 10, 2 -> 11.
  code('11'); // literal 0 has length 2
  code('0');
  put(127, 7); // literals 1..138 unused
  code('0');
  put(106, 7); // literals 139..255 unused
  code('11'); // end-of-block has length 2
  code('0');
  put(17, 7); // lengths 257..284 unused
  code('10'); // length 258 (symbol 285) has length 1
  code('10'); // distance 1 has length 1
  // Literal/length codes: 285 -> 0, literal 0 -> 10, end-of-block -> 11. Distance 1 -> 0.
  code('10');
  bit += matches * 2;
  code('11');
  return out.subarray(0, Math.ceil(bit / 8));
}

describe('readPackZip', () => {
  it('reads nested files, sorted by path, stored or deflated', () => {
    const meanings = text('cards:\n  fool: 愚者\n');
    const files = readPackZip(
      zip({
        'deck.yaml': DECK,
        cards: { 'fool.png': [PNG, { level: 0 }], '愚者.png': PNG },
        meanings: { 'zh-CN.yaml': meanings },
        'a\\b.yaml': text('windows: true\n'),
        LICENSE: text('MIT'),
      }),
    );
    expect([...files.keys()]).toEqual([
      'LICENSE',
      'a/b.yaml',
      'cards/fool.png',
      'cards/愚者.png',
      'deck.yaml',
      'meanings/zh-CN.yaml',
    ]);
    expect(files.get('cards/fool.png')).toEqual(PNG);
    expect(new TextDecoder().decode(files.get('meanings/zh-CN.yaml'))).toBe(
      'cards:\n  fool: 愚者\n',
    );
    expect(files.get('deck.yaml')).toEqual(DECK);
  });

  it('returns copies, not views of the input, even for a Node Buffer', () => {
    const input = Buffer.from(zip({ 'notes.md': [text('stored'), { level: 0 }] }));
    const files = readPackZip(input);
    input.fill(0);
    expect(files.get('notes.md')).toEqual(text('stored'));
    expect(files.get('notes.md')?.constructor).toBe(Uint8Array);
  });

  it('finds the end record behind an archive comment', () => {
    const z = zip({ 'deck.yaml': DECK });
    // The comment holds a fake end-record signature that must be skipped.
    const comment = text(`PK\x05\x06${'x'.repeat(26)}`);
    const commented = new Uint8Array(z.length + comment.length);
    commented.set(z);
    commented.set(comment, z.length);
    new DataView(commented.buffer).setUint16(z.length - 2, comment.length, true);
    expect([...readPackZip(commented).keys()]).toEqual(['deck.yaml']);
  });

  it('refuses every unsafe path at once and never drops one silently', () => {
    const err = readError(
      zip({
        'deck.yaml': DECK,
        '../evil.yaml': DECK,
        '/abs.yaml': DECK,
        'C:\\x.yaml': DECK,
        'a//b.yaml': DECK,
        'a/../../up.yaml': DECK,
        'nul\0.yaml': DECK,
      }),
    );
    expect(err.issues.map((i) => i.code)).toEqual(Array(6).fill('PATH_INVALID'));
    expect(err.issues.map((i) => i.file)).toContain('nul\\u0000.yaml');
    expect(err.issues[0]?.hint).toBeTruthy();
  });

  it('refuses names that are not UTF-8', () => {
    const z = patch(zip({ 'bad-X.yaml': DECK }), 0, (v, cd, local) => {
      v.setUint8(cd + CD.name + 4, 0xff);
      v.setUint8(local + LOCAL.name + 4, 0xff);
    });
    expect(codes(z)).toEqual(['PATH_INVALID']);
  });

  it.each([
    ['a symlink', 0o120777],
    ['a FIFO', 0o010644],
    ['a character device', 0o020644],
    ['a socket', 0o140755],
  ])('refuses %s', (_, mode) => {
    const z = zip({
      'deck.yaml': DECK,
      'link.yaml': [text('../../etc/passwd'), { os: 3, attrs: mode * 65536 }],
    });
    const err = readError(z);
    expect(err.issues.map((i) => [i.code, i.file])).toEqual([['SYMLINK_NOT_ALLOWED', 'link.yaml']]);
  });

  it('accepts regular files with or without unix type bits', () => {
    const files = readPackZip(
      zip({
        'deck.yaml': [DECK, { os: 3, attrs: 0o100644 * 65536 }],
        'notes.md': [text('hi'), { os: 3, attrs: 0o644 * 65536 }],
        'dir/': [new Uint8Array(0), { os: 3, attrs: 0o040755 * 65536 }],
      }),
    );
    expect([...files.keys()]).toEqual(['deck.yaml', 'notes.md']);
  });

  it('lists every disallowed file type in one error', () => {
    const err = readError(
      zip({
        'deck.yaml': DECK,
        'run.exe': DECK,
        'app.js': DECK,
        'logo.svg': DECK,
        'index.html': DECK,
        'x.sh': DECK,
      }),
    );
    expect(err.issues.map((i) => [i.code, i.file])).toEqual([
      ['FILE_TYPE_NOT_ALLOWED', 'run.exe'],
      ['FILE_TYPE_NOT_ALLOWED', 'app.js'],
      ['FILE_TYPE_NOT_ALLOWED', 'logo.svg'],
      ['FILE_TYPE_NOT_ALLOWED', 'index.html'],
      ['FILE_TYPE_NOT_ALLOWED', 'x.sh'],
    ]);
  });

  it.each([
    ['letter case', 'Deck.yaml', 'deck.yaml'],
    ['Unicode form', 'caf\u00e9.yaml', 'cafe\u0301.yaml'],
    ['a file used as a folder', 'a.png', 'a.png/b.yaml'],
  ])('refuses paths that collide by %s', (_, a, b) => {
    expect(codes(zip({ [a]: PNG, [b]: DECK }))).toEqual(['PATH_DUPLICATE']);
  });

  it('skips directory entries and OS clutter', () => {
    const junk = text('junk');
    const files = readPackZip(
      zip({
        'cards/': new Uint8Array(0),
        'cards/a.png': PNG,
        'deck.yaml': DECK,
        '.DS_Store': junk,
        'cards/.DS_Store': junk,
        '__MACOSX/._deck.yaml': junk,
        '__MACOSX/cards/._a.exe': junk,
        'Thumbs.db': junk,
        '.git/config': junk,
      }),
    );
    expect([...files.keys()]).toEqual(['cards/a.png', 'deck.yaml']);
  });

  it('strips the single top-level folder of a zipped directory', () => {
    const files = readPackZip(
      zip({
        'my-pack/deck.yaml': DECK,
        'my-pack/cards/a.png': PNG,
        '__MACOSX/my-pack/._deck.yaml': text('junk'),
      }),
    );
    expect([...files.keys()]).toEqual(['cards/a.png', 'deck.yaml']);
  });

  describe('limits', () => {
    it('caps the raw entry count before reading entries', () => {
      const z = zip({
        'a.yaml': DECK,
        'b.yaml': DECK,
        'c.yaml': DECK,
        'd.yaml': DECK,
        'e.yaml': DECK,
      });
      expect(codes(z, { maxFiles: 2 })).toEqual(['PACK_TOO_MANY_FILES']);
    });

    it('caps kept files, not folders or clutter', () => {
      expect(
        codes(zip({ 'a.yaml': DECK, 'b.yaml': DECK, 'c.yaml': DECK }), { maxFiles: 2 }),
      ).toEqual(['PACK_TOO_MANY_FILES']);
      const ok = zip({
        'cards/': new Uint8Array(0),
        '.DS_Store': DECK,
        'a.yaml': DECK,
        'b.yaml': DECK,
      });
      expect(readPackZip(ok, { maxFiles: 2 }).size).toBe(2);
    });

    it('caps one file, with a lower cap for text', () => {
      const big = new Uint8Array(200).fill(7);
      expect(codes(zip({ 'a.png': big }), { maxFileBytes: 100 })).toEqual(['FILE_TOO_LARGE']);
      expect(codes(zip({ 'a.yaml': big }), { maxTextFileBytes: 100 })).toEqual(['FILE_TOO_LARGE']);
      expect(readPackZip(zip({ 'a.png': big }), { maxTextFileBytes: 100 }).size).toBe(1);
    });

    it('caps the total and the input size', () => {
      const z = zip({ 'a.yaml': text('x'.repeat(250)), 'b.yaml': text('y'.repeat(250)) });
      expect(z.length).toBeLessThan(400);
      expect(codes(z, { maxTotalBytes: 400 })).toEqual(['PACK_TOO_LARGE']);
      expect(codes(z, { maxTotalBytes: 10 })).toEqual(['PACK_TOO_LARGE']);
    });

    it('refuses suspicious compression ratios above the minimum size', () => {
      const MiB = 1024 * 1024;
      expect(codes(zip({ 'big.yaml': new Uint8Array(2 * MiB) }))).toEqual(['ZIP_RATIO_EXCEEDED']);
      expect(readPackZip(zip({ 'small.yaml': new Uint8Array(MiB / 2) })).size).toBe(1);
    });

    it('aborts an entry that inflates past its declared size without inflating it all', () => {
      const bomb = deflateBomb(1000);
      expect(inflateSync(bomb)).toEqual(new Uint8Array(1 + 258 * 1000));
      // 2 MiB of stream would inflate to about 2 GiB; the central directory claims 1000 bytes.
      // Inflating it whole takes seconds (or runs out of memory), hence the tight timeout.
      const z = patch(
        zip({ 'bomb.yaml': [deflateBomb(8 * 1024 * 1024), { level: 0 }] }),
        0,
        (v, cd, local) => {
          v.setUint16(cd + CD.method, 8, true);
          v.setUint16(local + LOCAL.method, 8, true);
          v.setUint32(cd + CD.size, 1000, true);
        },
      );
      const err = readError(z);
      expect(err.issues.map((i) => i.code)).toEqual(['ZIP_INVALID']);
      expect(err.message).toContain('more than the 1000 bytes it declares');
    }, 2000);

    it('uses the defaults when no limits are given', () => {
      expect(DEFAULT_PACK_LIMITS.maxFiles).toBeGreaterThan(0);
      expect(readPackZip(zip({ 'deck.yaml': DECK })).size).toBe(1);
    });
  });

  describe('corrupt or unsupported archives', () => {
    const base = () => zip({ 'deck.yaml': DECK, 'notes.md': [text('stored'), { level: 0 }] });

    it.each([
      ['empty input', new Uint8Array(0)],
      ['garbage', text('this is not a zip file at all, just text')],
      ['a truncated end', base().subarray(0, base().length - 10)],
      ['a truncated middle', base().subarray(0, Math.floor(base().length / 2))],
    ])('refuses %s', (_, bytes) => {
      expect(codes(bytes)).toEqual(['ZIP_INVALID']);
    });

    it.each([
      ['a deflated', 0],
      ['a stored', 1],
    ])('refuses %s entry with a wrong CRC-32', (_, index) => {
      const z = patch(base(), index, (v, cd) =>
        v.setUint32(cd + CD.crc, v.getUint32(cd + CD.crc, true) ^ 1, true),
      );
      expect(readError(z).message).toContain('CRC-32');
    });

    type Edit = (v: DataView, cd: number, local: number, eocd: number) => void;
    it.each<[string, string, Edit]>([
      ['encrypted entries', 'encrypted', (v, cd) => v.setUint16(cd + CD.flags, 1, true)],
      ['other compression methods', 'method 12', (v, cd) => v.setUint16(cd + CD.method, 12, true)],
      ['Zip64 size markers', 'Zip64', (v, cd) => v.setUint32(cd + CD.size, 0xffffffff, true)],
      [
        'multi-disk archives',
        'multi-part',
        (v, _cd, _local, eocd) => v.setUint16(eocd + 4, 1, true),
      ],
      [
        'data past the end',
        'runs past',
        (v, cd) => v.setUint32(cd + CD.compressed, 0xffffff, true),
      ],
      [
        'a mismatched local header',
        'does not match',
        (v, _cd, local) => v.setUint8(local + LOCAL.name, 0x44),
      ],
      [
        'a missing local header',
        'missing local header',
        (v, cd) => v.setUint32(cd + CD.local, 7, true),
      ],
      [
        'a wrong entry count',
        'entry count',
        (v, _cd, _local, eocd) => {
          v.setUint16(eocd + 8, 1, true);
          v.setUint16(eocd + 10, 1, true);
        },
      ],
    ])('refuses %s', (_, fragment, edit) => {
      const err = readError(patch(base(), 0, edit));
      expect(err.issues.map((i) => i.code)).toEqual(['ZIP_INVALID']);
      expect(err.message).toContain(fragment);
    });

    it('refuses a stored entry whose two sizes differ', () => {
      const z = patch(base(), 1, (v, cd) => v.setUint32(cd + CD.size, 3, true));
      expect(codes(z)).toEqual(['ZIP_INVALID']);
    });

    it('refuses deflate data that is corrupt or shorter than declared', () => {
      const corrupt = patch(base(), 0, (v, _cd, local) => {
        const data = local + 30 + v.getUint16(local + 26, true);
        v.setUint8(data, 0xff);
      });
      expect(codes(corrupt)).toEqual(['ZIP_INVALID']);
      const longer = patch(base(), 0, (v, cd) => v.setUint32(cd + CD.size, DECK.length + 1, true));
      expect(readError(longer).message).toContain(`inflates to ${DECK.length} bytes`);
    });

    it('refuses two entries that share the same bytes', () => {
      const z = patch(zip({ 'a.yaml': DECK, 'b.yaml': DECK }), 1, (v, cd) => {
        v.setUint32(cd + CD.local, 0, true);
        v.setUint8(cd + CD.name, 'a'.charCodeAt(0));
      });
      expect(readError(z).message).toContain('share bytes');
    });

    it('refuses an entry whose data runs into the next entry', () => {
      const z = patch(zip({ 'a.yaml': DECK, 'b.yaml': DECK }), 0, (v, cd) => {
        v.setUint32(cd + CD.compressed, v.getUint32(cd + CD.compressed, true) + 10, true);
      });
      expect(readError(z).message).toContain('share bytes');
    });
  });
});

describe('stripSingleRootFolder', () => {
  const map = (...paths: string[]) => new Map(paths.map((p) => [p, new Uint8Array(0)]));

  it('strips one shared top-level folder', () => {
    expect([...stripSingleRootFolder(map('p/deck.yaml', 'p/cards/a.png')).keys()]).toEqual([
      'deck.yaml',
      'cards/a.png',
    ]);
  });

  it.each([
    ['a manifest at the root', ['deck.yaml', 'cards/a.png']],
    ['two top-level folders', ['a/deck.yaml', 'b/deck.yaml']],
    ['folders that share only a prefix', ['ab/deck.yaml', 'abc/x.yaml']],
    ['no files', []],
  ])('leaves %s alone', (_, paths) => {
    expect([...stripSingleRootFolder(map(...paths)).keys()]).toEqual(paths);
  });
});

describe('readZipEntries with a total ratio', () => {
  const policy = (totalRatio?: { minBytes: number; max: number }) => ({
    limits: { ...DEFAULT_PACK_LIMITS },
    path: (name: string) => name,
    allow: () => undefined,
    checkSize: () => undefined,
    ...(totalRatio ? { totalRatio } : {}),
  });
  // 100 files of 1 MiB minus a byte: each under the per-file ratio floor, 100 MiB together, a few KiB zipped
  const many = () =>
    zip(
      Object.fromEntries(
        Array.from({ length: 100 }, (_, i) => [`f${i}.txt`, new Uint8Array(1024 * 1024 - 1)]),
      ),
    );

  it('refuses, before inflating, many files that each stay under the per-file floor', () => {
    const z = many();
    expect(readZipEntries(z, policy()).size).toBe(100);
    let issue: unknown;
    try {
      readZipEntries(z, policy({ minBytes: 1024 * 1024, max: 100 }));
    } catch (e) {
      issue = e;
    }
    expect(issue).toBeInstanceOf(PackReadError);
    expect((issue as PackReadError).issues[0]?.code).toBe('ZIP_RATIO_EXCEEDED');
  });

  it('lets a small total through whatever its ratio, and leaves the pack reader alone', () => {
    const small = zip({ 'a.txt': new Uint8Array(500_000), 'b.txt': new Uint8Array(400_000) });
    expect(readZipEntries(small, policy({ minBytes: 1024 * 1024, max: 100 })).size).toBe(2);
    // the pack reader has no total ratio: the same zip is read as before
    expect(readPackZip(many(), { maxTotalBytes: 200 * 1024 * 1024 }).size).toBe(100);
  });
});
