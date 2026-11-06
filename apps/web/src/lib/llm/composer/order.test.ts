import { describe, expect, it } from 'vitest';
import {
  addBlock,
  canMove,
  displayOrder,
  move,
  moveTo,
  poolGroups,
  removeBlock,
  sameDraft,
} from './order.js';

const ids = ['guardrail.g', 'persona.b', 'method.m', 'persona.a', 'output.o'];

describe('composer ordering', () => {
  it('shows category order (stable within a category) or the manual order', () => {
    expect(displayOrder(ids, 'category')).toEqual([
      'persona.b',
      'persona.a',
      'method.m',
      'output.o',
      'guardrail.g',
    ]);
    expect(displayOrder(ids, 'manual')).toEqual(ids);
    expect(displayOrder(['persona.a', 'persona.a'], 'manual')).toEqual(['persona.a']);
  });

  it('moves among the same category only, in category mode', () => {
    expect(canMove(ids, 'category', 0, -1)).toBe(false);
    expect(canMove(ids, 'category', 1, 1)).toBe(false); // persona.a -> method.m crosses a category
    expect(move(ids, 'category', 0, 1).slice(0, 2)).toEqual(['persona.a', 'persona.b']);
    expect(move(ids, 'category', 2, 1)).toEqual(displayOrder(ids, 'category'));
  });

  it('moves freely in manual mode and refuses the ends', () => {
    expect(move(ids, 'manual', 0, 1).slice(0, 2)).toEqual(['persona.b', 'guardrail.g']);
    expect(move(ids, 'manual', 4, -1).slice(3)).toEqual(['output.o', 'persona.a']);
    expect(canMove(ids, 'manual', 0, -1)).toBe(false);
    expect(canMove(ids, 'manual', 4, 1)).toBe(false);
    expect(move(ids, 'manual', 0, -1)).toEqual(ids);
  });

  it('drops a block on another (same category in category mode)', () => {
    expect(moveTo(ids, 'manual', 0, 3)).toEqual([
      'persona.b',
      'method.m',
      'persona.a',
      'guardrail.g',
      'output.o',
    ]);
    expect(moveTo(ids, 'category', 1, 0).slice(0, 2)).toEqual(['persona.a', 'persona.b']);
    expect(moveTo(ids, 'category', 0, 2)).toEqual(displayOrder(ids, 'category')); // other category: no change
  });

  it('adds at the end of its category and removes by index', () => {
    expect(addBlock(ids, 'persona.c', 'category').slice(0, 3)).toEqual([
      'persona.b',
      'persona.a',
      'persona.c',
    ]);
    expect(addBlock(ids, 'persona.c', 'manual').at(-1)).toBe('persona.c');
    expect(removeBlock(ids, 0, 'manual')).toEqual(ids.slice(1));
  });

  it('compares drafts by what they would render', () => {
    const a = { blocks: ids, order_mode: 'category', variables: { x: '1' } };
    expect(
      sameDraft(a, { ...a, blocks: ['persona.a', ...ids.filter((i) => i !== 'persona.a')] }),
    ).toBe(false);
    expect(sameDraft(a, { ...a, blocks: displayOrder(ids, 'category') })).toBe(true);
    expect(sameDraft(a, { ...a, variables: {} })).toBe(false);
  });

  it('groups the pool by category and searches title, id and text', () => {
    const pool = [
      { id: 'guardrail.x', category: 'guardrail', title: 'Calm', body: 'Never alarm.' },
      { id: 'persona.q', category: 'persona', title: 'Quiet reader', body: 'Speak softly.' },
      { id: 'persona.a', category: 'persona', title: 'Able reader', body: null },
    ];
    expect(poolGroups(pool, '').map((g) => g.category)).toEqual(['persona', 'guardrail']);
    expect(poolGroups(pool, '')[0]?.blocks.map((b) => b.id)).toEqual(['persona.a', 'persona.q']);
    expect(poolGroups(pool, 'ALARM').flatMap((g) => g.blocks.map((b) => b.id))).toEqual([
      'guardrail.x',
    ]);
    expect(poolGroups(pool, 'persona.a').flatMap((g) => g.blocks.map((b) => b.id))).toEqual([
      'persona.a',
    ]);
    expect(poolGroups(pool, 'zzz')).toEqual([]);
  });
});
