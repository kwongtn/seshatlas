// Trailer predictions -> Prediction drafts (SPEC §10.2 rule 4, §5.11). Only for an accepted
// interpretation: the caller decides that (P10); this turns what the model wrote into records.
import type { Horizon } from '../domain/prediction.js';
import type { Trailer } from '../domain/trailer.js';
import { defaultCheckInAt, type HorizonAnchor, resolveHorizon } from '../horizon/index.js';
import { addDays } from '../time.js';

/** What the server inserts as a Prediction (plus ids, status `open` and timestamps). */
export interface PredictionDraft {
  text: string;
  horizon: Horizon;
  confidence: number | null;
  check_in_at: string;
}

/** The longest prediction text kept (the manual form's limit); longer text is cut with an ellipsis. */
export const MAX_PREDICTION_CHARS = 2000;

function clip(s: string): string {
  const chars = [...s];
  return chars.length > MAX_PREDICTION_CHARS
    ? `${chars.slice(0, MAX_PREDICTION_CHARS - 1).join('')}…`
    : s;
}

/**
 * One draft per prediction with non-blank text (the trailer skeleton's empty `text: ""` creates
 * nothing). Horizons go through `resolveHorizon` against the reading's `occurred_at` and `tz`.
 * `check_in_at`: `check_in_after_days` when the model gave it, else `horizon.to`, else
 * `occurred_at + 21 days` (all DST-aware in the reading's tz).
 */
export function predictionDrafts(
  trailer: Pick<Trailer, 'predictions'>,
  anchor: HorizonAnchor,
): PredictionDraft[] {
  return (trailer.predictions ?? [])
    .filter((p) => p.text.trim().length > 0)
    .map((p) => {
      const horizon = resolveHorizon(p.horizon, anchor);
      return {
        text: clip(p.text.trim()),
        horizon,
        confidence: p.confidence ?? null,
        check_in_at:
          p.check_in_after_days !== undefined
            ? addDays(anchor.occurred_at, p.check_in_after_days, anchor.tz)
            : defaultCheckInAt(horizon, anchor),
      };
    });
}
