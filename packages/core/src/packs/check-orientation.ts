// Semantic checks for one orientation model (SPEC §6.3). Pure, so the web band editor can use it.
import { analyzeBands } from '../orientation/bands.js';
import { issue, type PackIssue } from './issues.js';
import type { OrientationModel } from './types.js';

const deg = (n: number) => `${n}°`;

/**
 * Issues for a schema-valid model; pointers are relative to the model (`/bands/2/fallback`).
 * Banded: `upright` present, unique keys, no empty band, fallbacks name a band, exact tiling.
 */
export function orientationModelIssues(model: OrientationModel): PackIssue[] {
  const out: PackIssue[] = [];
  const unused = (field: keyof OrientationModel, why: string) => {
    if (model[field] !== undefined) {
      out.push(
        issue('ORIENTATION_FIELD_UNUSED', `\`${field}\` is ignored by \`type: ${model.type}\`.`, {
          pointer: `/${field}`,
          hint: why,
        }),
      );
    }
  };
  if (model.type !== 'banded') unused('bands', 'Use `type: banded` to read by bands.');
  if (model.type !== 'continuous')
    unused('continuous_hint', 'Only `type: continuous` shows this hint.');
  if (model.type === 'banded' && model.labels !== undefined)
    unused('labels', 'Banded models take each label from its band.');
  if (model.type !== 'banded') return out;

  const bands = model.bands ?? [];
  const keys = new Set<string>();
  bands.forEach((b, i) => {
    if (keys.has(b.key)) {
      out.push(
        issue('BAND_KEY_DUPLICATE', `Band key \`${b.key}\` is used twice.`, {
          pointer: `/bands/${i}/key`,
          hint: 'Give every band its own key.',
        }),
      );
    }
    keys.add(b.key);
    if (b.from === b.to) {
      out.push(
        issue(
          'BAND_EMPTY',
          `Band \`${b.key}\` starts and ends at ${deg(b.from)}, so it covers nothing.`,
          {
            pointer: `/bands/${i}`,
            hint: 'A band covers `from` (inclusive) up to `to` (exclusive); it wraps through 0 when `from` > `to`.',
          },
        ),
      );
    }
  });
  if (!keys.has('upright')) {
    out.push(
      issue(
        'BAND_MISSING_UPRIGHT',
        'A banded model needs a band with `key: upright` (every fallback ends there).',
        {
          pointer: '/bands',
          hint: 'Rename the band around 0° to `upright`, e.g. `{ key: upright, from: 345, to: 15 }`.',
        },
      ),
    );
  }
  bands.forEach((b, i) => {
    if (b.fallback !== undefined && !keys.has(b.fallback)) {
      out.push(
        issue(
          'BAND_FALLBACK_UNKNOWN',
          `Band \`${b.key}\` falls back to \`${b.fallback}\`, which is not a band key.`,
          {
            pointer: `/bands/${i}/fallback`,
            hint: `Use one of ${[...keys].map((k) => `\`${k}\``).join(', ')}.`,
          },
        ),
      );
    }
  });
  const { gaps, overlaps } = analyzeBands(bands);
  for (const g of gaps) {
    out.push(
      issue(
        'BAND_GAP',
        `No band covers ${deg(g.from)} up to ${deg(g.to)}${g.from > g.to ? ' (through 0°)' : ''}.`,
        {
          pointer: '/bands',
          hint: "Bands must cover [0, 360) exactly once: make one band's `to` equal the next band's `from`.",
        },
      ),
    );
  }
  for (const o of overlaps) {
    out.push(
      issue(
        'BAND_OVERLAP',
        `Bands \`${o.keys[0]}\` and \`${o.keys[1]}\` both cover ${deg(o.from)} up to ${deg(o.to)}.`,
        {
          pointer: '/bands',
          hint: '`to` is exclusive: a band ending at 15 and the next starting at 15 do not overlap.',
        },
      ),
    );
  }
  return out;
}
