// The diagram-pack routes (the contract is core's api/routes-diagrams.ts). Instance-wide: a pack belongs to the data directory. The two
// reads need a session and read no user row; the review is for an administrator (the dispatcher refuses anyone else before this file
// runs). The import itself is `POST /api/packs/import` (packs/routes.ts), which takes the acknowledgement.
import { PackReadError, readPackZip } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';
import { notFound } from '../http/util.js';
import { installedDiagram, installedDiagrams } from './installed.js';
import { refusedReview, reviewFiles } from './review.js';

export const diagramHandlers = {
  'GET /api/chart-diagrams': (_i, req) => ({
    items: installedDiagrams(req.app).map((d) => d.summary),
  }),

  'GET /api/chart-diagrams/:ref': ({ params }, req) => {
    const d = installedDiagram(req.app, params.ref);
    if (!d) throw notFound('Diagram pack');
    return { summary: d.summary, hash: d.hash, files: d.files };
  },

  // Writes nothing: the answer is the review, findings included (a refused pack is a 200).
  'POST /api/chart-diagrams/validate': async ({ body }, req) => {
    let files: Map<string, Uint8Array>;
    try {
      files = readPackZip(new Uint8Array(await body.file.arrayBuffer()));
    } catch (e) {
      if (e instanceof PackReadError) return refusedReview(e.issues);
      throw e;
    }
    return reviewFiles(req.app, files);
  },
} satisfies Partial<Handlers>;
