// Cross-user recipe of the entity-transfer import (ET.2, ADR-0117 section 4.8). The route takes a file, so the attack is the file:
// an entry that merges into, or carries the id of, an entry of the other account. The answer is a 200 report either way (a
// merge into a foreign id is the TARGET_UNKNOWN of an unknown one, a foreign id in the file becomes a new entry), it must hold
// nothing of the other account, and the other account's rows must not change; the attacker's own new rows are allowed.
import { newId } from '@seshatlas/core';
import { importForm, transferZip } from '../../entities/transfer/testing.js';
import type { Attack } from './engine.js';
import type { Area } from './known-holes.js';

const probe = (id: string) =>
  transferZip({
    root: id,
    entities: [
      {
        id,
        name: 'Probe Person',
        stories: [{ id: newId(), date: '2026-01-02', text: 'A probe.' }],
      },
    ],
  });

export const area: Area = {
  recipes: {
    'POST /api/entity-transfer/import': {
      expect: 'no-canary',
      attack: (c): Attack[] => [
        // merge into the other account's entry, a dry run
        {
          form: () => importForm(probe(newId()), {}, true),
        },
        {
          form: () => {
            const id = newId();
            return importForm(
              probe(id),
              { decisions: { [id]: { action: 'merge', into: c.f.entity } } },
              true,
            );
          },
        },
        // the file carries the other account's entry id: a dry run, then the commit
        { echo: [c.f.entity], form: () => importForm(probe(c.f.entity), {}, true) },
        { echo: [c.f.entity], form: () => importForm(probe(c.f.entity), {}, false) },
      ],
      control: 'ok',
      digest: 'new-rows-ok',
      note: 'The owner running the same files merges into its own entry, so the control is a success; the attacker gets a report with nothing of the owner in it.',
    },
  },
  holes: {},
};
