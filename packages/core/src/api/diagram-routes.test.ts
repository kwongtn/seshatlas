// The diagram pack routes, the acknowledgement on the pack import, and the two refusals (CP phase 3, ADR-0134 items 1, 6 and 7): the
// contract the server and the web build to.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diagramFilesFromText } from '../chartviz/diagram-pack/files.js';
import { parseChartDiagram } from '../chartviz/diagram-pack/load.js';
import { diagramImportReview } from '../chartviz/diagram-pack/review.js';
import { EXAMPLE_NAMES, EXAMPLES, loadExampleMethod } from '../chartviz/diagram-pack/test-util.js';
import { AppError, ERRORS, Problem } from '../errors.js';
import { routes } from './routes.js';
import { accessOf } from './spec.js';
import {
  DIAGRAM_FILES_LIMITS,
  DIAGRAM_PACK_REASONS,
  DiagramPackFiles,
  DiagramPackList,
  DiagramRefParams,
  DiagramValidateBody,
  diagramPackReason,
  diagramPackUnknown,
} from './views/diagram.js';
import { PackImportBody } from './views/packs.js';

const summaryOf = async (name: (typeof EXAMPLE_NAMES)[number]) => {
  const method = await loadExampleMethod(name);
  const r = diagramImportReview(method.data, {
    packId: method.manifest.id,
    version: method.manifest.version,
  });
  if (!r.summary) throw new Error('refused');
  return r.summary;
};
const hash = `sha256:${'a'.repeat(64)}`;
const file = () => new File(['x'], 'pack.zip', { type: 'application/zip' });

describe('GET /api/chart-diagrams', () => {
  it('is a read-only session route that reads no user row', () => {
    const r = routes['GET /api/chart-diagrams'];
    expect([r.auth, r.csrf, accessOf(r)]).toEqual(['session', false, 'shared']);
    expect('responseType' in r).toBe(false);
  });

  it('answers { items: DiagramPackSummary[] } and nothing more', async () => {
    const s = await summaryOf('maya-numerals');
    expect(DiagramPackList.safeParse({ items: [] }).success).toBe(true);
    expect(DiagramPackList.safeParse({ items: [s] }).success).toBe(true);
    expect(DiagramPackList.safeParse({ items: [{ ...s, path: '/data/x' }] }).success).toBe(false);
    expect(DiagramPackList.safeParse({ items: [s], extra: 1 }).success).toBe(false);
  });
});

describe('POST /api/chart-diagrams/validate', () => {
  it('is an administrator write that takes one zip as multipart and writes nothing', () => {
    const r = routes['POST /api/chart-diagrams/validate'];
    expect([r.auth, r.csrf, accessOf(r), r.bodyType]).toEqual([
      'session',
      true,
      'admin',
      'multipart',
    ]);
    expect(r.errors).toEqual(['ADMIN_ONLY', 'UNSUPPORTED_MEDIA_TYPE']);
    expect('status' in r).toBe(false); // a 200: a refused pack is a review with problems
  });

  it('needs a non-empty file and no other field', () => {
    expect(DiagramValidateBody.safeParse({ file: file() }).success).toBe(true);
    expect(DiagramValidateBody.safeParse({}).success).toBe(false);
    expect(DiagramValidateBody.safeParse({ file: new File([], 'a.zip') }).success).toBe(false);
    expect(DiagramValidateBody.safeParse({ file: file(), ack: 'true' }).success).toBe(false);
  });
});

describe('GET /api/chart-diagrams/:ref', () => {
  it('is a read-only session route, like the method data it is modelled on', () => {
    const r = routes['GET /api/chart-diagrams/:ref'];
    expect([r.auth, r.csrf, accessOf(r)]).toEqual(['session', false, 'shared']);
    expect(routes['GET /api/methods/:ref/data'].params).toBeDefined();
  });

  it('takes a pack id or an id@version, and refuses anything that could be a path', () => {
    for (const ref of [
      'diagram-maya-numerals',
      'kwongtn/demo',
      'demo-pack@1.0.0',
      'kwongtn/demo@1.2.0-rc.1+b5',
    ])
      expect(DiagramRefParams.safeParse({ ref }).success, ref).toBe(true);
    for (const ref of ['', '../x', 'a/../b', 'Demo', 'demo@1', 'demo@', 'a b', 'demo/ring/x'])
      expect(DiagramRefParams.safeParse({ ref }).success, ref).toBe(false);
    expect(DiagramRefParams.safeParse({ ref: 'demo-pack', extra: 1 }).success).toBe(false);
  });

  it('answers the summary, the checksum and the text of the files, capped by the loader and the reader', async () => {
    const summary = await summaryOf('maya-numerals');
    const ok = { summary, hash, files: { './diagram.yaml': 'a: 1', './art.yaml': 'b: 2' } };
    expect(DiagramPackFiles.safeParse(ok).success).toBe(true);
    expect(DIAGRAM_FILES_LIMITS).toEqual({ files: 10, bytesPerFile: 4 * 1024 * 1024 });
    expect(DiagramPackFiles.safeParse({ ...ok, hash: 'abc' }).success).toBe(false);
    expect(DiagramPackFiles.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(DiagramPackFiles.safeParse({ ...ok, files: { a: 1 } }).success).toBe(false);
    const eleven = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`./f${i}.json`, '{}']));
    expect(DiagramPackFiles.safeParse({ ...ok, files: eleven }).success).toBe(false);
    expect(
      DiagramPackFiles.safeParse({
        ...ok,
        files: { './diagram.yaml': 'x'.repeat(4 * 1024 * 1024 + 1) },
      }).success,
    ).toBe(false);
  });
});

describe('diagramFilesFromText', () => {
  it.each(EXAMPLE_NAMES)(
    'turns the text of the files of %s into what parseChartDiagram takes',
    (name) => {
      const dir = join(EXAMPLES, name);
      const text: Record<string, string> = {};
      for (const f of ['diagram.yaml', 'art.yaml']) {
        try {
          text[`./${f}`] = readFileSync(join(dir, f), 'utf8');
        } catch {}
      }
      for (const f of readdirSync(join(dir, 'samples')))
        text[`./samples/${f}`] = readFileSync(join(dir, 'samples', f), 'utf8');
      const read = diagramFilesFromText(text);
      expect(read.problems).toEqual([]);
      const parsed = parseChartDiagram(read.files, { packId: `diagram-${name}` });
      expect(parsed.problems).toEqual([]);
      expect(parsed.pack).not.toBeNull();
    },
  );

  it('names a file that is not YAML or JSON, or does not parse, and never repeats its content', () => {
    const r = diagramFilesFromText({
      './diagram.yaml': 'a: [unclosed',
      './samples/x.json': '{"secret": ',
      './art.svg': '<svg onload="evil()"/>',
    });
    expect(r.files).toEqual({});
    expect(r.problems.map((p) => p.file).sort()).toEqual([
      './art.svg',
      './diagram.yaml',
      './samples/x.json',
    ]);
    expect(JSON.stringify(r.problems)).not.toContain('evil');
    expect(JSON.stringify(r.problems)).not.toContain('secret');
  });
});

describe('POST /api/packs/import takes the acknowledgement of a diagram pack', () => {
  it('has an optional `ack` that is the word true, exactly like the glyph install', () => {
    expect(PackImportBody.safeParse({ file: file() }).success).toBe(true);
    expect(PackImportBody.safeParse({ file: file(), ack: 'true' }).success).toBe(true);
    for (const ack of ['false', 'yes', '', true, 1, 'TRUE'])
      expect(PackImportBody.safeParse({ file: file(), ack }).success, String(ack)).toBe(false);
    expect(
      PackImportBody.safeParse({ file: file(), on_conflict: 'replace', ack: 'true' }).success,
    ).toBe(true);
    expect(PackImportBody.safeParse({ file: file(), acknowledged: 'true' }).success).toBe(false);
  });

  it('lists DIAGRAM_ACK_REQUIRED among the errors of the import route', () => {
    expect(routes['POST /api/packs/import'].errors).toContain('DIAGRAM_ACK_REQUIRED');
    expect(routes['POST /api/packs/import'].errors).toContain('PACK_INVALID');
  });
});

describe('DIAGRAM_PACK_UNKNOWN and DIAGRAM_ACK_REQUIRED', () => {
  it('are 422 codes of the closed list, and the chart export route can answer the first', () => {
    expect(ERRORS.DIAGRAM_PACK_UNKNOWN[0]).toBe(422);
    expect(ERRORS.DIAGRAM_ACK_REQUIRED[0]).toBe(422);
    expect(routes['POST /api/entities/:id/charts/export'].errors).toContain('DIAGRAM_PACK_UNKNOWN');
  });

  it('carry the reason as the whole detail, and nothing else', () => {
    expect(DIAGRAM_PACK_REASONS).toEqual(['not_installed', 'disabled', 'invalid', 'incompatible']);
    for (const reason of DIAGRAM_PACK_REASONS) {
      const e = diagramPackUnknown(reason);
      expect(e).toBeInstanceOf(AppError);
      expect([e.code, e.status, e.detail]).toEqual(['DIAGRAM_PACK_UNKNOWN', 422, reason]);
      const p = Problem.parse(e.toProblem());
      expect(p.detail).toBe(reason);
      expect(p.errors).toEqual([
        { code: 'DIAGRAM_PACK_UNKNOWN', detail: reason, pointer: '/body/chart' },
      ]);
      expect(diagramPackReason(AppError.fromProblem(p))).toBe(reason);
    }
  });

  it('are read back only for the right code and a known word', () => {
    expect(diagramPackReason({ code: 'DIAGRAM_PACK_UNKNOWN', detail: 'gone' })).toBeNull();
    expect(diagramPackReason({ code: 'DIAGRAM_PACK_UNKNOWN' })).toBeNull();
    expect(diagramPackReason({ code: 'NOT_FOUND', detail: 'disabled' })).toBeNull();
  });
});
