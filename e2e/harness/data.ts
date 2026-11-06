import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
// Readings the tests record through the API. Every card is named explicitly (P1): nothing here
// chooses a card.
export const RWS = 'rws-1909@1.0.0';

export interface PlacementInput {
  role: 'position' | 'jumper' | 'clarifier' | 'significator' | 'extra';
  position_key?: string;
  card_ref: string;
  rotation_deg?: number;
  sequence: number;
}

export function readingBody(over: Record<string, unknown> = {}) {
  return {
    kind: 'reading',
    method: 'tarot',
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'Beta now or later?',
    deck_ref: RWS,
    spread_ref: 'single-card@1.0.0',
    placements: [
      { role: 'position', position_key: 'card', card_ref: 'rws-1909/major-17', sequence: 1 },
    ] satisfies PlacementInput[],
    ...over,
  };
}

/** The SPEC Appendix B horseshoe: the draw the owner made, card by card. */
export const HORSESHOE: {
  key: string;
  label: string;
  card: string;
  query: string;
  reversed?: boolean;
}[] = [
  { key: 'past', label: 'Past', card: 'rws-1909/pentacles-08', query: '8p' },
  { key: 'present', label: 'Present', card: 'rws-1909/swords-02', query: '2s', reversed: true },
  { key: 'hidden', label: 'Hidden influences', card: 'rws-1909/major-18', query: 'moon' },
  { key: 'obstacle', label: 'Obstacles', card: 'rws-1909/wands-05', query: '5w' },
  { key: 'environment', label: 'Environment', card: 'rws-1909/swords-queen', query: 'qs' },
  { key: 'advice', label: 'Advice', card: 'rws-1909/major-14', query: 'temperance' },
  { key: 'outcome', label: 'Outcome', card: 'rws-1909/cups-03', query: '3c' },
];

export function horseshoeBody(over: Record<string, unknown> = {}) {
  return readingBody({
    spread_ref: 'horseshoe-7@1.0.0',
    question: 'Project Lighthouse: beta now or later?',
    placements: HORSESHOE.map((p, i) => ({
      role: 'position',
      position_key: p.key,
      card_ref: p.card,
      rotation_deg: p.reversed ? 180 : 0,
      sequence: i + 1,
    })),
    ...over,
  });
}

/** Zips a pack directory (files at the archive root) for `POST /api/packs/import`. */
export function zipDir(dir: string, edit: (path: string, text: string) => string = (_, t) => t) {
  const files: Record<string, Uint8Array> = {};
  const walk = (rel: string) => {
    for (const name of readdirSync(join(dir, rel))) {
      const path = rel ? `${rel}/${name}` : name;
      if (statSync(join(dir, path)).isDirectory()) walk(path);
      else {
        const bytes = readFileSync(join(dir, path));
        files[path] = /\.(ya?ml|json|md)$/.test(name)
          ? strToU8(edit(path, bytes.toString('utf8')))
          : new Uint8Array(bytes);
      }
    }
  };
  walk('');
  return Buffer.from(zipSync(files));
}
