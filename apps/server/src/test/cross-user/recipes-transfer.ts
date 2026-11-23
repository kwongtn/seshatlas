// Cross-user recipes of the entity-transfer export (ET.1, ADR-0117): both routes take the id of one entry, so the attack is the
// other account asking for it. A foreign id must get the 404 of an unknown id, and the export must write nothing for the attacker
// (its audit row is written only after the ownership check). The zip is compressed, so the canary scan here cannot read it:
// transfer/export.test.ts reads the unzipped files of an own export.
import type { Area } from './known-holes.js';

export const area: Area = {
  recipes: {
    'GET /api/entities/:id/transfer/related': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity } }),
    },
    'POST /api/entities/:id/transfer/export': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.entity },
        json: { include_readings: true, related: {} },
      }),
    },
  },
  holes: {},
};
