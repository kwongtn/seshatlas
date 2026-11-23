// The photo pipeline (SPEC §14.2): sniff, decode with sharp under a pixel cap, re-encode to WebP with the metadata stripped. The
// upload route and the entity-transfer import run every photo through the same function, so what is stored is always its output.
import { AppError } from '@seshatlas/core';
import sharp, { type Exif } from 'sharp';

// Caps: 50 MP input (a 48 MP phone photo passes, a pixel bomb does not; checked from the header before
// any pixel is decoded), stored long edge 4096 px, thumbnails 480 px. Bytes: LIMITS.attachment_bytes.
export const MAX_PIXELS = 50_000_000;
const MAX_EDGE = 4096;
export const THUMB_EDGE = 480;

type Format = 'jpeg' | 'png' | 'webp' | 'heif';

function sniff(b: Buffer): Format | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return 'webp';
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'heif'; // ISO BMFF; only AV1 (AVIF) passes below
  return null;
}

const unsupported = () =>
  new AppError('UNSUPPORTED_MEDIA_TYPE', { detail: 'Upload a JPEG, PNG, WebP or AVIF photo' });

const unreadable = () =>
  new AppError('VALIDATION_FAILED', {
    errors: [
      {
        code: 'IMAGE_UNREADABLE',
        detail: 'The image is damaged or incomplete',
        pointer: '/body/file',
      },
    ],
  });

/**
 * keep_metadata: Make and Model (IFD0) and DateTimeOriginal (Exif IFD), read with a bounded TIFF
 * walk. Sharp cannot drop single tags, so this whitelist is rewritten and the GPS IFD never is.
 */
function keptExif(exif: Buffer | undefined): Exif {
  if (!exif) return {};
  try {
    const t = exif.subarray(exif.toString('latin1', 0, 6) === 'Exif\0\0' ? 6 : 0);
    const le = t.toString('latin1', 0, 2) === 'II';
    const u16 = (o: number) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
    const u32 = (o: number) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
    let sub = 0;
    /** The short printable ASCII values of one IFD by tag; notes the Exif sub-IFD offset. */
    const ascii = (ifd: number) => {
      const out: Record<number, string> = {};
      for (let i = 0, n = u16(ifd); i < n; i++) {
        const e = ifd + 2 + i * 12;
        const [tag, type, count] = [u16(e), u16(e + 2), u32(e + 4)];
        if (tag === 0x8769) sub = u32(e + 8);
        if (type !== 2 || count > 64) continue;
        const at = count <= 4 ? e + 8 : u32(e + 8);
        const v = t
          .toString('latin1', at, at + count)
          .replace(/[^\x20-\x7e]/g, '')
          .trim();
        if (v) out[tag] = v;
      }
      return out;
    };
    const ifd0 = ascii(u32(4));
    const exifIfd = sub ? ascii(sub) : {};
    const dir = (entries: [string, string | undefined][]) =>
      Object.fromEntries(entries.filter((kv): kv is [string, string] => kv[1] !== undefined));
    return {
      IFD0: dir([
        ['Make', ifd0[0x010f]],
        ['Model', ifd0[0x0110]],
      ]),
      IFD2: dir([['DateTimeOriginal', exifIfd[0x9003]]]),
    };
  } catch {
    return {}; // unreadable EXIF keeps nothing
  }
}

export async function reencode(input: Buffer, keep: boolean) {
  const format = sniff(input);
  if (!format) throw unsupported();
  // Header only (no pixels decoded), so a tiny file declaring 20000x20000 costs nothing.
  const meta = await sharp(input, { limitInputPixels: false })
    .metadata()
    .catch(() => {
      throw unreadable();
    });
  // Polyglot defence: the decoder must agree with the magic bytes. HEIC (hevc) is not decodable here.
  if (meta.format !== format || (format === 'heif' && meta.compression !== 'av1'))
    throw unsupported();
  if (meta.width * meta.height > MAX_PIXELS)
    throw new AppError('PAYLOAD_TOO_LARGE', {
      detail: `Photos may have up to ${MAX_PIXELS / 1e6} megapixels`,
    });
  let img = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'truncated' })
    .autoOrient()
    .resize(MAX_EDGE, MAX_EDGE, { fit: 'inside', withoutEnlargement: true });
  if (keep) img = img.keepIccProfile().withExif(keptExif(meta.exif));
  try {
    const { data, info } = await img.webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw unreadable();
  }
}
