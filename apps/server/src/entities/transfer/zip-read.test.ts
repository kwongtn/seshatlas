// The reader of an untrusted transfer zip (ET.2, ADR-0117 section 4.1): every way a hostile or damaged file is refused, and
// that a refusal never carries a path or content.
import { createHash } from 'node:crypto';
import { newId } from '@seshatlas/core';
import { type Zippable, zipSync } from 'fflate';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { AT, type FxZip, photo, transferFiles, transferZip } from './testing.js';
import { readTransferZip, TransferInvalid, type TransferInvalidReason } from './zip-read.js';

const enc = (s: string) => new TextEncoder().encode(s);
const R = newId();
const E2 = newId();
const base = (): FxZip => ({ root: R, entities: [{ id: R, name: 'Root Person' }] });

async function reason(bytes: Uint8Array): Promise<TransferInvalidReason | undefined> {
  try {
    await readTransferZip(bytes);
  } catch (e) {
    if (e instanceof TransferInvalid) return e.reason;
    throw e;
  }
  return undefined;
}
const zip = (files: Zippable) => zipSync(files, { mtime: new Date(Date.UTC(2026, 0, 1)) });

// Central directory and local header offsets (APPNOTE 4.3.12), as the pack reader's tests patch them.
const CD = { host: 5, flags: 8, crc: 16, name: 46, attrs: 38 };
function patch(
  z: Uint8Array,
  index: number,
  edit: (v: DataView, cd: number, local: number) => void,
): Uint8Array {
  const out = z.slice();
  const v = new DataView(out.buffer);
  const eocd = out.length - 22;
  let cd = v.getUint32(eocd + 16, true);
  for (let i = 0; i < index; i++)
    cd += 46 + v.getUint16(cd + 28, true) + v.getUint16(cd + 30, true) + v.getUint16(cd + 32, true);
  edit(v, cd, v.getUint32(cd + 42, true));
  return out;
}

describe('readTransferZip', () => {
  it('reads a transfer zip: manifest, entities, readings and photos', async () => {
    const p = await photo(1);
    const rid = newId();
    const z = await readTransferZip(
      transferZip({
        ...base(),
        entities: [
          {
            id: R,
            name: 'Root Person',
            aliases: ['Rooty'],
            stories: [{ id: newId(), date: '2026-01-02', text: 'A story.' }],
          },
          { id: E2, role: 'placeholder', name: 'Person A' },
        ],
        readings: [
          {
            id: rid,
            querent: { type: 'entity', id: R },
            mentions: [E2],
            photos: [{ id: newId(), bytes: p }],
          },
        ],
      }),
    );
    expect(z.manifest.root).toBe(R);
    expect(z.entities.map((e) => [e.id, e.role, e.name])).toEqual([
      [R, 'root', 'Root Person'],
      [E2, 'placeholder', 'Person A'],
    ]);
    expect(z.entities[0]?.stories).toHaveLength(1);
    expect(z.readings.map((r) => r.front.id)).toEqual([rid]);
    expect(z.readings[0]?.attachments).toHaveLength(1);
    expect(z.files.size).toBe(1);
  });

  it('refuses names outside the four allowed forms, all of them, without echoing one', async () => {
    const bad = [
      'notes.txt',
      '.DS_Store',
      '__MACOSX/entities/x.md',
      'entities/../x.md',
      '../transfer.yaml',
      '/transfer.yaml',
      'entities\\x.md',
      `entities/${R.toUpperCase()}.md`,
      `Entities/${R}.md`,
      `entities/${R}.md.bak`,
      `readings/${R}.md/extra`,
      'attachments/zz/abc.webp',
      `attachments/ab/${'a'.repeat(64)}.WEBP`,
      `transfer.yaml.old`,
    ];
    for (const name of bad) {
      const files = transferFiles(base());
      files[name] = enc('x');
      let thrown: unknown;
      try {
        await readTransferZip(zip(files));
      } catch (e) {
        thrown = e;
      }
      expect(thrown, name).toBeInstanceOf(TransferInvalid);
      expect(JSON.stringify(thrown), name).not.toContain('notes');
      expect((thrown as TransferInvalid).message, name).not.toContain(name);
    }
  });

  it('says "not a transfer file" for an ordinary one-entry export, which has no transfer.yaml', async () => {
    expect(
      await reason(
        zip({
          'entity.yaml': enc('id: x\n'),
          'entity.md': enc('# x\n'),
          'readings/2026-a.md': enc('x'),
        }),
      ),
    ).toBe('NO_MANIFEST');
    expect(await reason(zip({ 'entities/x.md': enc('x') }))).toBe('NO_MANIFEST');
    // a transfer file with a stray name is damaged, not an ordinary export
    expect(await reason(zip({ ...transferFiles(base()), 'stray.txt': enc('x') }))).toBe(
      'NOT_A_ZIP',
    );
    expect(await reason(enc('this is not a zip at all'))).toBe('NOT_A_ZIP');
  });

  it('refuses a duplicate path', async () => {
    const other = newId();
    const out = zip({
      'transfer.yaml': enc('a'),
      [`entities/${R}.md`]: enc('b'),
      [`entities/${other}.md`]: enc('c'),
    });
    // give the third entry the second's name, in its local header and in the central directory
    const text = new TextDecoder('latin1').decode(out);
    for (
      let k = text.indexOf(`entities/${other}.md`);
      k >= 0;
      k = text.indexOf(`entities/${other}.md`, k + 1)
    )
      out.set(enc(`entities/${R}.md`), k);
    expect(await reason(out)).toBe('NOT_A_ZIP');
  });

  it('refuses a bad CRC, an encrypted entry and a symlink', async () => {
    const z = transferZip(base());
    expect(await reason(patch(z, 1, (v, cd) => v.setUint32(cd + CD.crc, 0xdeadbeef, true)))).toBe(
      'NOT_A_ZIP',
    );
    expect(
      await reason(
        patch(z, 1, (v, cd) =>
          v.setUint16(cd + CD.flags, v.getUint16(cd + CD.flags, true) | 1, true),
        ),
      ),
    ).toBe('NOT_A_ZIP');
    expect(
      await reason(
        patch(z, 1, (v, cd) => {
          v.setUint8(cd + CD.host, 3); // made on Unix
          v.setUint32(cd + CD.attrs, 0o120777 << 16, true); // S_IFLNK
        }),
      ),
    ).toBe('NOT_A_ZIP');
  });

  it('refuses a file that compresses suspiciously well, and one over the text cap', async () => {
    const files = transferFiles(base());
    files[`readings/${newId()}.md`] = new Uint8Array(3 * 1024 * 1024).fill(97); // 3 MiB of 'a': far over 100:1
    expect(await reason(zip(files))).toBe('NOT_A_ZIP');
    const big = transferFiles(base());
    big[`readings/${newId()}.md`] = [
      new Uint8Array(5 * 1024 * 1024).map((_, i) => (i * 7919) % 251),
      { level: 0 },
    ];
    expect(await reason(zip(big))).toBe('NOT_A_ZIP');
  });

  it('refuses a manifest that does not match the files', async () => {
    const e = { id: R, role: 'root' as const };
    const m = (over: Record<string, unknown>) => ({
      schema: 'seshatlas/entity-transfer/v1',
      exported_at: AT,
      root: R,
      entities: [e],
      readings: [],
      ...over,
    });
    // an entity file the manifest does not list, and a listed one with no file
    expect(
      await reason(
        transferZip({
          ...base(),
          entities: [
            { id: R, name: 'A' },
            { id: E2, name: 'B' },
          ],
          manifest: m({}),
        }),
      ),
    ).toBe('MANIFEST');
    expect(
      await reason(
        transferZip({ ...base(), manifest: m({ entities: [e, { id: E2, role: 'bring' }] }) }),
      ),
    ).toBe('MANIFEST');
    // two roots, a root that is not the manifest's, a duplicate id, a reading with no file
    expect(
      await reason(
        transferZip({
          ...base(),
          entities: [
            { id: R, name: 'A' },
            { id: E2, name: 'B' },
          ],
          manifest: m({ entities: [e, { id: E2, role: 'root' }] }),
        }),
      ),
    ).toBe('MANIFEST');
    expect(await reason(transferZip({ ...base(), manifest: m({ root: E2 }) }))).toBe('MANIFEST');
    expect(await reason(transferZip({ ...base(), manifest: m({ entities: [e, e] }) }))).toBe(
      'MANIFEST',
    );
    expect(await reason(transferZip({ ...base(), manifest: m({ readings: [newId()] }) }))).toBe(
      'MANIFEST',
    );
    expect(
      await reason(
        transferZip({ ...base(), manifest: m({ schema: 'seshatlas/entity-transfer/v2' }) }),
      ),
    ).toBe('MANIFEST');
    expect(await reason(transferZip({ ...base(), manifest: m({ extra: 1 }) }))).toBe('MANIFEST');
  });

  it('refuses records that do not fit, and names only the file id', async () => {
    const rid = newId();
    // front-matter id differs from the file name
    const wrong = transferFiles(base());
    wrong[`entities/${R}.md`] = enc(
      (wrong[`entities/${R}.md`] as Uint8Array).length
        ? new TextDecoder().decode(wrong[`entities/${R}.md`] as Uint8Array).replace(R, E2)
        : '',
    );
    let thrown: unknown;
    try {
      await readTransferZip(zip(wrong));
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toMatchObject({ reason: 'MISMATCH', file: R });
    // an unknown front-matter key (the entity schema is strict)
    expect(
      await reason(
        transferZip({ ...base(), entities: [{ id: R, name: 'A', front: { surprise: true } }] }),
      ),
    ).toBe('FILE');
    // a reading that names an entry the zip does not hold
    expect(
      await reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, querent: { type: 'entity', id: newId() } }],
        }),
      ),
    ).toBe('REFERENCE');
    expect(
      await reason(transferZip({ ...base(), readings: [{ id: rid, mentions: [newId()] }] })),
    ).toBe('REFERENCE');
    // an interpretation answering a later revision than the reading has, a prediction of nothing, a follow-up of nothing
    expect(
      await reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, interpretations: [{ id: newId(), revision: 3 }] }],
        }),
      ),
    ).toBe('MISMATCH');
    expect(
      await reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, predictions: [{ id: newId(), interpretation_id: newId() }] }],
        }),
      ),
    ).toBe('MISMATCH');
    expect(
      await reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, followups: [{ id: newId(), prediction_id: newId() }] }],
        }),
      ),
    ).toBe('MISMATCH');
    // an id used twice in the file
    const dup = newId();
    expect(
      await reason(
        transferZip({
          ...base(),
          readings: [
            {
              id: rid,
              interpretations: [{ id: dup }],
              predictions: [{ id: dup, interpretation_id: dup }],
            },
          ],
        }),
      ),
    ).toBe('MISMATCH');
  });

  it('refuses a marker block that is never closed, before the format scans for it', async () => {
    const files = transferFiles(base());
    const text = new TextDecoder().decode(files[`entities/${R}.md`] as Uint8Array);
    files[`entities/${R}.md`] = enc(`${text}\n${'<!-- story id=x -->\n'.repeat(5000)}`);
    expect(await reason(zip(files))).toBe('FILE');
  });

  it('believes nothing a record says about a photo: size, type and extension come from the re-encoded file', async () => {
    const rid = newId();
    const p = await photo(2);
    const withPhoto = (over: Partial<{ size: number; mime: string; ext: string }> = {}) =>
      transferZip({
        ...base(),
        readings: [{ id: rid, photos: [{ id: newId(), bytes: p, ...over }] }],
      });
    // a size the record understates (the quota counts it), a type that is not the image's: both are overwritten from the output
    for (const over of [{}, { size: 10 }, { mime: 'text/html' }, { mime: 'image/png' }]) {
      const z = await readTransferZip(withPhoto(over));
      const a = z.readings[0]?.attachments[0];
      expect(a).toMatchObject({ mime: 'image/webp', ext: 'webp', exif_stripped: true });
      const file = z.files.get(`${a?.sha256}.webp`);
      expect(file?.data.length).toBe(a?.bytes);
      expect(
        createHash('sha256')
          .update(file?.data as Uint8Array)
          .digest('hex'),
      ).toBe(a?.sha256);
    }
    // bytes that are no image: the photo is left out and counted, the reading comes in
    const html = enc('<html><script>alert(1)</script></html>');
    const z = await readTransferZip(
      transferZip({
        ...base(),
        readings: [{ id: rid, photos: [{ id: newId(), bytes: html, mime: 'image/webp' }] }],
      }),
    );
    expect(z.readings).toHaveLength(1);
    expect(z.readings[0]?.attachments).toEqual([]);
    expect(z.skipped.get(rid)).toBe(1);
    expect(z.files.size).toBe(0);
    // a record whose file is missing, one whose file holds other bytes, and a file no record uses
    const files = transferFiles({
      ...base(),
      readings: [{ id: rid, photos: [{ id: newId(), bytes: p }] }],
    });
    const path = Object.keys(files).find((k) => k.startsWith('attachments/')) as string;
    const gone = { ...files };
    delete gone[path];
    expect(await reason(zip(gone))).toBe('ATTACHMENT');
    expect(await reason(zip({ ...files, [path]: enc('<html><script>alert(1)</script>') }))).toBe(
      'ATTACHMENT', // its hash is not the record's
    );
    expect(await reason(zip({ ...files, [`attachments/ab/${'b'.repeat(64)}.webp`]: p }))).toBe(
      'ATTACHMENT',
    );
    // a record that belongs to an entry, or to an interpretation the reading does not have
    expect(
      await reason(
        transferZip({
          ...base(),
          readings: [
            {
              id: rid,
              photos: [{ id: newId(), bytes: p, owner_type: 'interpretation', owner_id: newId() }],
            },
          ],
        }),
      ),
    ).toBe('MISMATCH');
  });
});

describe('photos are stored as the upload route stores them', () => {
  it('drops the metadata a record says is stripped: GPS data in the file is gone from the output', async () => {
    const jpeg = await sharp({
      create: { width: 16, height: 12, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .withExif({
        IFD0: { Make: 'Canary Camera' },
        IFD3: {
          GPSLatitudeRef: 'N',
          GPSLatitude: '3/1 7/1 0/1',
          GPSLongitudeRef: 'E',
          GPSLongitude: '101/1 41/1 0/1',
        },
      })
      .toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const rid = newId();
    const z = await readTransferZip(
      transferZip({
        ...base(),
        readings: [
          { id: rid, photos: [{ id: newId(), bytes: jpeg, mime: 'image/jpeg', ext: 'jpg' }] },
        ],
      }),
    );
    const a = z.readings[0]?.attachments[0];
    expect(a).toMatchObject({
      mime: 'image/webp',
      ext: 'webp',
      width: 16,
      height: 12,
      exif_stripped: true,
    });
    expect(a?.sha256).not.toBe(createHash('sha256').update(jpeg).digest('hex'));
    const out = z.files.get(`${a?.sha256}.webp`)?.data as Uint8Array;
    expect((await sharp(out).metadata()).exif).toBeUndefined();
    expect(Buffer.from(out).includes('Canary')).toBe(false);
  });

  it('refuses a value nested deeper than 32 levels, in a front matter, a cast or a block', async () => {
    let deep: unknown = 1;
    for (let i = 0; i < 40; i++) deep = { n: deep };
    const rid = newId();
    expect(
      await reason(transferZip({ ...base(), readings: [{ id: rid, front: { cast: deep } }] })),
    ).toBe('FILE');
    expect(
      await reason(
        transferZip({ ...base(), entities: [{ id: R, name: 'A', front: { birth: deep } }] }),
      ),
    ).toBe('FILE');
    let ok: unknown = 1;
    for (let i = 0; i < 20; i++) ok = { n: ok };
    expect(
      await reason(transferZip({ ...base(), readings: [{ id: rid, front: { cast: ok } }] })),
    ).toBeUndefined();
    // a manifest too
    expect(
      await reason(
        transferZip({
          ...base(),
          manifest: {
            schema: 'seshatlas/entity-transfer/v1',
            exported_at: AT,
            root: R,
            entities: [{ id: R, role: 'root' }],
            readings: [],
            deep,
          },
        }),
      ),
    ).toBe('MANIFEST');
  });

  it('refuses by the declared sizes before inflating: text over its cap, text over its total, many small files over the ratio', async () => {
    const text = (n: number) => new Uint8Array(n).fill(97);
    const files = (extra: Zippable) => zip({ ...transferFiles(base()), ...extra });
    // one text file over 1 MiB
    expect(await reason(files({ [`readings/${newId()}.md`]: text(1024 * 1024 + 1) }))).toBe(
      'NOT_A_ZIP',
    );
    // 17 text files of 1 MiB: each within its cap, 17 MiB together over the 16 MiB total (stored, so no ratio is involved)
    const many: Zippable = {};
    for (let i = 0; i < 17; i++) many[`readings/${newId()}.md`] = [text(1024 * 1024), { level: 0 }];
    expect(await reason(files(many))).toBe('NOT_A_ZIP');
    // 100 photos of 1 MiB minus a byte of zeros: under the per-file ratio floor each, 100 MiB expanded from a few KiB
    const bombs: Zippable = {};
    for (let i = 0; i < 100; i++) {
      const hex = i.toString(16).padStart(64, '0');
      bombs[`attachments/${hex.slice(0, 2)}/${hex}.webp`] = new Uint8Array(1024 * 1024 - 1);
    }
    const bomb = files(bombs);
    const t0 = Date.now();
    expect(await reason(bomb)).toBe('NOT_A_ZIP');
    // refused from the directory alone: nothing was inflated (inflating 100 MiB takes a good second)
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});
