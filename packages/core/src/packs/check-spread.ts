// Spread pack semantics (SPEC §6.5, §6.8).
import { DEFAULT_GRID_NAMING, expandSpread } from '../spreads/expand.js';
import { type Doc, duplicates, esc, type Run, reportAt } from './run.js';
import type { LoadedSpread, SpreadManifest } from './types.js';

export function checkSpread(run: Run, doc: Doc<SpreadManifest>, base: string): LoadedSpread {
  const spread = doc.value;
  const { layout, positions } = spread;
  let expandable = true;

  for (const [key, idx] of duplicates(positions, (p) => p.key)) {
    for (const i of idx.slice(1)) {
      reportAt(
        run,
        doc,
        `/positions/${i}/key`,
        'SPREAD_POSITION_DUPLICATE',
        `Position key \`${key}\` is used ${idx.length} times.`,
        'Every position needs its own key.',
      );
    }
    expandable = false;
  }
  if (layout.type === 'grid') {
    const naming = layout.naming ?? DEFAULT_GRID_NAMING;
    if (layout.cols === undefined || layout.rows === undefined) {
      reportAt(
        run,
        doc,
        '/layout',
        'SPREAD_GRID_INCOMPLETE',
        'A grid layout needs `cols` and `rows`.',
        'e.g. `layout: { type: grid, cols: 3, rows: 3 }`.',
      );
      expandable = false;
    } else if (!naming.includes('{row}') || !naming.includes('{col}')) {
      reportAt(
        run,
        doc,
        '/layout/naming',
        'SPREAD_GRID_INCOMPLETE',
        `Grid naming \`${naming}\` must contain both \`{row}\` and \`{col}\`, or cell keys collide.`,
        `The default is \`${DEFAULT_GRID_NAMING}\`.`,
      );
      expandable = false;
    }
  }
  if (layout.type === 'free') {
    positions.forEach((p, i) => {
      if (p.x === undefined || p.y === undefined) {
        reportAt(
          run,
          doc,
          `/positions/${i}`,
          'SPREAD_POSITION_XY_MISSING',
          `Position \`${p.key}\` needs \`x\` and \`y\` (0 to 1) in a free layout.`,
          'Or use `layout: { type: none }` for a list without geometry.',
        );
      }
    });
  }
  const { min_cards: min, max_cards: max } = spread;
  if (min !== undefined && max !== undefined && min > max) {
    reportAt(
      run,
      doc,
      '/min_cards',
      'SPREAD_CARD_RANGE',
      `\`min_cards\` (${min}) is greater than \`max_cards\` (${max}).`,
    );
    expandable = false;
  }

  if (expandable) {
    const expanded = expandSpread(spread);
    for (const [order, idx] of duplicates(expanded, (p) => String(p.order))) {
      const keys = idx.map((i) => `\`${expanded[i]?.key}\``).join(', ');
      const listed = positions.findIndex((p) => p.order === Number(order));
      reportAt(
        run,
        doc,
        listed >= 0 ? `/positions/${listed}/order` : '/positions',
        'SPREAD_ORDER_DUPLICATE',
        `Positions ${keys} share \`order: ${order}\`.`,
        'Orders are 1-based and unique (grid cells are numbered row by row).',
      );
    }
    const keys = new Set(expanded.map((p) => p.key));
    for (const key of Object.keys(spread.houses?.map ?? {})) {
      if (!keys.has(key))
        reportAt(
          run,
          doc,
          `/houses/map/${esc(key)}`,
          'SPREAD_HOUSE_UNKNOWN',
          `\`houses.map\` names position \`${key}\`, which the spread does not have.`,
        );
    }
  }
  return { kind: 'spread', path: doc.path, base, manifest: spread };
}
