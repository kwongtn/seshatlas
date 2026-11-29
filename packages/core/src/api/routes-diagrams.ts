// Diagram packs (CP phase 3, ADR-0134 items 6 and 7). Spread into `routes` (routes.ts). The packs are instance-wide method packs with
// `adapter: chart-diagram`: listing and reading them is for any session; the review before an import is for an administrator. The import
// itself is `POST /api/packs/import`, which takes the acknowledgement (`ack`) when the zip is a diagram pack.
import {
  DiagramImportReview,
  DiagramPackFiles,
  DiagramPackList,
  DiagramRefParams,
  DiagramValidateBody,
} from './views/diagram.js';

const read = { auth: 'session', csrf: false } as const;
const adminWrite = { auth: 'session', access: 'admin', csrf: true } as const;

export const diagramRoutes = {
  'GET /api/chart-diagrams': {
    summary:
      "The installed, enabled, newest-version diagram packs (method packs with `adapter: chart-diagram`): id, version, name as the pack gives it, provider, the pictures it draws with their options, every credit (what, licence, author, source, attribution, use), whether the pack is shareable, `reads_place`, when it was installed and whether a guide serves it. Instance-wide; installing a pack adds it to nobody's tabs or picker (the person chooses, `chart_diagrams`).",
    ...read,
    access: 'shared',
    response: DiagramPackList,
  },
  'POST /api/chart-diagrams/validate': {
    summary:
      'Review a diagram pack\'s zip without installing it: writes nothing. Answers the checks of the pack reader and the diagram loader as typed findings (`problems`: a code, the file and a fixed sentence; never a payload), the summary (credits, licences, `use`, options), the P2 lint of the pack\'s strings as `warnings` (a place and a word, never the string) and the key of the sentence "the importer is responsible for having the right to use and store it" (`needs_ack` is always true). A refused pack is still a 200 with `problems` and no summary. Administrators only.',
    ...adminWrite,
    body: DiagramValidateBody,
    bodyType: 'multipart',
    response: DiagramImportReview,
    errors: ['ADMIN_ONLY', 'UNSUPPORTED_MEDIA_TYPE'],
  },
  'GET /api/chart-diagrams/:ref': {
    summary:
      'One installed, enabled diagram pack for the browser: its summary, its checksum (`hash`) and the text of its own files (`diagram.yaml`, `art.yaml`, `samples/*.json`), so the page draws the picture from a chart payload with the engine the server uses. A pack id means its newest installed version; an `id@version` pins one. A ref that is not an installed, enabled diagram pack answers 404.',
    ...read,
    access: 'shared',
    params: DiagramRefParams,
    response: DiagramPackFiles,
  },
} as const;
