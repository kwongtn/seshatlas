// The reader of an untrusted transfer zip (ET.2, ADR-0117 section 4.1): every way a hostile or damaged file is refused, and
// that a refusal never carries a path or content.
import { newId } from '@seshatlas/core';
import { type Zippable, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { AT, type FxZip, photo, transferFiles, transferZip } from './testing.js';
import { readTransferZip, TransferInvalid, type TransferInvalidReason } from './zip-read.js';

const enc = (s: string) => new TextEncoder().encode(s);
const R = newId();
const E2 = newId();
const base = (): FxZip => ({ root: R, entities: [{ id: R, name: 'Root Person' }] });

function reason(bytes: Uint8Array): TransferInvalidReason | undefined {
  try {
    readTransferZip(bytes);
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
    const z = readTransferZip(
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

  it('refuses names outside the four allowed forms, all of them, without echoing one', () => {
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
        readTransferZip(zip(files));
      } catch (e) {
        thrown = e;
      }
      expect(thrown, name).toBeInstanceOf(TransferInvalid);
      expect(JSON.stringify(thrown), name).not.toContain('notes');
      expect((thrown as TransferInvalid).message, name).not.toContain(name);
    }
  });

  it('says "not a transfer file" for an ordinary one-entry export, which has no transfer.yaml', () => {
    expect(
      reason(
        zip({
          'entity.yaml': enc('id: x\n'),
          'entity.md': enc('# x\n'),
          'readings/2026-a.md': enc('x'),
        }),
      ),
    ).toBe('NO_MANIFEST');
    expect(reason(zip({ 'entities/x.md': enc('x') }))).toBe('NO_MANIFEST');
    // a transfer file with a stray name is damaged, not an ordinary export
    expect(reason(zip({ ...transferFiles(base()), 'stray.txt': enc('x') }))).toBe('NOT_A_ZIP');
    expect(reason(enc('this is not a zip at all'))).toBe('NOT_A_ZIP');
  });

  it('refuses a duplicate path', () => {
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
    expect(reason(out)).toBe('NOT_A_ZIP');
  });

  it('refuses a bad CRC, an encrypted entry and a symlink', () => {
    const z = transferZip(base());
    expect(reason(patch(z, 1, (v, cd) => v.setUint32(cd + CD.crc, 0xdeadbeef, true)))).toBe(
      'NOT_A_ZIP',
    );
    expect(
      reason(
        patch(z, 1, (v, cd) =>
          v.setUint16(cd + CD.flags, v.getUint16(cd + CD.flags, true) | 1, true),
        ),
      ),
    ).toBe('NOT_A_ZIP');
    expect(
      reason(
        patch(z, 1, (v, cd) => {
          v.setUint8(cd + CD.host, 3); // made on Unix
          v.setUint32(cd + CD.attrs, 0o120777 << 16, true); // S_IFLNK
        }),
      ),
    ).toBe('NOT_A_ZIP');
  });

  it('refuses a file that compresses suspiciously well, and one over the text cap', () => {
    const files = transferFiles(base());
    files[`readings/${newId()}.md`] = new Uint8Array(3 * 1024 * 1024).fill(97); // 3 MiB of 'a': far over 100:1
    expect(reason(zip(files))).toBe('NOT_A_ZIP');
    const big = transferFiles(base());
    big[`readings/${newId()}.md`] = [
      new Uint8Array(5 * 1024 * 1024).map((_, i) => (i * 7919) % 251),
      { level: 0 },
    ];
    expect(reason(zip(big))).toBe('NOT_A_ZIP');
  });

  it('refuses a manifest that does not match the files', () => {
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
      reason(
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
      reason(transferZip({ ...base(), manifest: m({ entities: [e, { id: E2, role: 'bring' }] }) })),
    ).toBe('MANIFEST');
    // two roots, a root that is not the manifest's, a duplicate id, a reading with no file
    expect(
      reason(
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
    expect(reason(transferZip({ ...base(), manifest: m({ root: E2 }) }))).toBe('MANIFEST');
    expect(reason(transferZip({ ...base(), manifest: m({ entities: [e, e] }) }))).toBe('MANIFEST');
    expect(reason(transferZip({ ...base(), manifest: m({ readings: [newId()] }) }))).toBe(
      'MANIFEST',
    );
    expect(
      reason(transferZip({ ...base(), manifest: m({ schema: 'seshatlas/entity-transfer/v2' }) })),
    ).toBe('MANIFEST');
    expect(reason(transferZip({ ...base(), manifest: m({ extra: 1 }) }))).toBe('MANIFEST');
  });

  it('refuses records that do not fit, and names only the file id', () => {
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
      readTransferZip(zip(wrong));
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toMatchObject({ reason: 'MISMATCH', file: R });
    // an unknown front-matter key (the entity schema is strict)
    expect(
      reason(
        transferZip({ ...base(), entities: [{ id: R, name: 'A', front: { surprise: true } }] }),
      ),
    ).toBe('FILE');
    // a reading that names an entry the zip does not hold
    expect(
      reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, querent: { type: 'entity', id: newId() } }],
        }),
      ),
    ).toBe('REFERENCE');
    expect(reason(transferZip({ ...base(), readings: [{ id: rid, mentions: [newId()] }] }))).toBe(
      'REFERENCE',
    );
    // an interpretation answering a later revision than the reading has, a prediction of nothing, a follow-up of nothing
    expect(
      reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, interpretations: [{ id: newId(), revision: 3 }] }],
        }),
      ),
    ).toBe('MISMATCH');
    expect(
      reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, predictions: [{ id: newId(), interpretation_id: newId() }] }],
        }),
      ),
    ).toBe('MISMATCH');
    expect(
      reason(
        transferZip({
          ...base(),
          readings: [{ id: rid, followups: [{ id: newId(), prediction_id: newId() }] }],
        }),
      ),
    ).toBe('MISMATCH');
    // an id used twice in the file
    const dup = newId();
    expect(
      reason(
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

  it('refuses a marker block that is never closed, before the format scans for it', () => {
    const files = transferFiles(base());
    const text = new TextDecoder().decode(files[`entities/${R}.md`] as Uint8Array);
    files[`entities/${R}.md`] = enc(`${text}\n${'<!-- story id=x -->\n'.repeat(5000)}`);
    expect(reason(zip(files))).toBe('FILE');
  });

  it('checks every photo against its record: the file, its hash, its size, its type', async () => {
    const rid = newId();
    const p = await photo(2);
    const withPhoto = (over: Partial<{ size: number; mime: string; ext: string }> = {}) =>
      transferZip({
        ...base(),
        readings: [{ id: rid, photos: [{ id: newId(), bytes: p, ...over }] }],
      });
    expect(reason(withPhoto())).toBeUndefined();
    // a size the record understates (the quota counts it)
    expect(reason(withPhoto({ size: 10 }))).toBe('ATTACHMENT');
    // a type the bytes do not have: html served from our origin as an image
    expect(reason(withPhoto({ mime: 'text/html' }))).toBe('ATTACHMENT');
    expect(reason(withPhoto({ mime: 'image/png' }))).toBe('ATTACHMENT');
    // a record whose file is missing, one whose file holds other bytes, and a file no record uses
    const files = transferFiles({
      ...base(),
      readings: [{ id: rid, photos: [{ id: newId(), bytes: p }] }],
    });
    const path = Object.keys(files).find((k) => k.startsWith('attachments/')) as string;
    const gone = { ...files };
    delete gone[path];
    expect(reason(zip(gone))).toBe('ATTACHMENT');
    expect(reason(zip({ ...files, [path]: enc('<html><script>alert(1)</script>') }))).toBe(
      'ATTACHMENT',
    );
    expect(reason(zip({ ...files, [`attachments/ab/${'b'.repeat(64)}.webp`]: p }))).toBe(
      'ATTACHMENT',
    );
    // a record that belongs to an entry, or to an interpretation the reading does not have
    expect(
      reason(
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
