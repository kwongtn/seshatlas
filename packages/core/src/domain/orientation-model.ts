// Orientation model as served by the API (SPEC §5.6, §6.3). Mirrors `$defs/orientationModel` in
// schemas/common.v1.json; a parity test runs Ajv and Zod on the same cases and checks that these
// types and the engine's generated ones (`PackSchema.OrientationModel`) are interchangeable, so
// values flow into ../orientation without casts. The engine leaves these public names to domain.
import { z } from 'zod';
import { Degrees, I18n, OrientationKey } from './common.js';

export const OrientationType = z.enum(['none', 'binary', 'banded', 'continuous']);
export type OrientationType = z.infer<typeof OrientationType>;

export const OrientationBand = z.strictObject({
  key: OrientationKey,
  from: Degrees,
  to: Degrees,
  label: I18n.exactOptional(),
  fallback: OrientationKey.exactOptional(),
  hint: I18n.exactOptional(),
});
export type OrientationBand = z.output<typeof OrientationBand>;

export const OrientationModel = z
  .strictObject({
    type: OrientationType,
    labels: z.record(OrientationKey, I18n).exactOptional(),
    zero: z.literal('top').exactOptional(),
    direction: z.literal('clockwise').exactOptional(),
    bands: z.array(OrientationBand).min(2).exactOptional(),
    continuous_hint: I18n.exactOptional(),
  })
  .refine((m) => m.type !== 'banded' || m.bands !== undefined, {
    message: 'A banded model needs bands',
    path: ['bands'],
    params: { code: 'BANDS_REQUIRED' },
  });
export type OrientationModel = z.output<typeof OrientationModel>;
