// Request bodies, bounded before parsing (docs/IMPLEMENTATION.md §6 "Input").
import { AppError } from '@seshatlas/core';

/** Reads at most `limit` bytes; PAYLOAD_TOO_LARGE as soon as the stream (or Content-Length) exceeds it. */
export async function readLimited(request: Request, limit: number): Promise<Uint8Array> {
  const declared = Number(request.headers.get('content-length') ?? Number.NaN);
  if (declared > limit) throw new AppError('PAYLOAD_TOO_LARGE');
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      throw new AppError('PAYLOAD_TOO_LARGE');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

function mediaType(request: Request): string {
  return (request.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

export async function readJson(request: Request, limit: number): Promise<unknown> {
  if (mediaType(request) !== 'application/json')
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', { detail: 'Send application/json' });
  const bytes = await readLimited(request, limit);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new AppError('BAD_REQUEST', { detail: 'The body is not valid JSON' });
  }
}

/** Multipart fields as an object: files as `File`, other fields as strings (first value wins). */
export async function readMultipart(
  request: Request,
  limit: number,
): Promise<Record<string, unknown>> {
  if (mediaType(request) !== 'multipart/form-data')
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', { detail: 'Send multipart/form-data' });
  const bytes = await readLimited(request, limit);
  let form: FormData;
  try {
    form = await new Response(bytes as Uint8Array<ArrayBuffer>, {
      headers: { 'content-type': request.headers.get('content-type') ?? '' },
    }).formData();
  } catch {
    throw new AppError('BAD_REQUEST', { detail: 'The multipart body could not be read' });
  }
  const out: Record<string, unknown> = Object.create(null);
  for (const [key, value] of form.entries()) {
    if (key in out)
      throw new AppError('VALIDATION_FAILED', {
        errors: [
          {
            code: 'DUPLICATE_FIELD',
            detail: `${key} is given twice`,
            pointer: `/body/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`,
          },
        ],
      });
    out[key] = value;
  }
  return out;
}
