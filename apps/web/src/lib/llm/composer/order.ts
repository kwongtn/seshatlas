// The composer's list logic (SPEC §10.3), pure so it is easy to test. `blocks` is the template's ordered ids.
// In `category` mode the bundle renders `persona → method → context → question → output → guardrail` (stable
// within a category), so the list shows that order and a block moves only among blocks of its own category;
// in `manual` mode the list order is the render order. `composePrompt` (core) does the real ordering.
import { PROMPT_CATEGORIES } from '@seshatlas/core';

export type Category = (typeof PROMPT_CATEGORIES)[number];
export type OrderMode = 'category' | 'manual';

/** What the composer edits: the template's blocks, how they are ordered and the variables it defines. */
export interface Draft {
  blocks: string[];
  order_mode: OrderMode;
  variables: Record<string, string>;
}

export const categoryOf = (id: string): string => id.slice(0, id.indexOf('.'));

const rank = (id: string) => {
  const i = PROMPT_CATEGORIES.indexOf(categoryOf(id) as Category);
  return i < 0 ? PROMPT_CATEGORIES.length : i;
};

/** The ids once, in the order the bundle renders them. */
export function displayOrder(blocks: readonly string[], mode: OrderMode): string[] {
  const ids = [...new Set(blocks)];
  return mode === 'manual'
    ? ids
    : ids
        .map((id, i) => ({ id, i }))
        .sort((a, b) => rank(a.id) - rank(b.id) || a.i - b.i)
        .map((x) => x.id);
}

/** Whether the block at `index` of the displayed list can swap with its neighbour (-1 up, 1 down). */
export function canMove(blocks: readonly string[], mode: OrderMode, index: number, delta: -1 | 1) {
  const list = displayOrder(blocks, mode);
  const other = list[index + delta];
  const here = list[index];
  if (other === undefined || here === undefined) return false;
  return mode === 'manual' || categoryOf(other) === categoryOf(here);
}

/** Swaps the block at `index` with its neighbour; the list is returned unchanged when it cannot move. */
export function move(blocks: readonly string[], mode: OrderMode, index: number, delta: -1 | 1) {
  const list = displayOrder(blocks, mode);
  if (!canMove(blocks, mode, index, delta)) return list;
  const a = list[index] as string;
  list[index] = list[index + delta] as string;
  list[index + delta] = a;
  return list;
}

/** Drag and drop: the block at `from` takes the place of the block at `to` (same category in `category` mode). */
export function moveTo(blocks: readonly string[], mode: OrderMode, from: number, to: number) {
  const list = displayOrder(blocks, mode);
  const id = list[from];
  const target = list[to];
  if (id === undefined || target === undefined || from === to) return list;
  if (mode === 'category' && categoryOf(id) !== categoryOf(target)) return list;
  list.splice(from, 1);
  list.splice(to, 0, id);
  return list;
}

export function addBlock(blocks: readonly string[], id: string, mode: OrderMode): string[] {
  return displayOrder([...blocks, id], mode);
}

export function removeBlock(blocks: readonly string[], index: number, mode: OrderMode): string[] {
  return displayOrder(blocks, mode).filter((_, i) => i !== index);
}

export interface PoolBlock {
  id: string;
  category: string;
  title: string;
  body: string | null;
}

/** The pool grouped by category (renders in prompt order), each group sorted by title; `query` matches title, id and text. */
export function poolGroups<B extends PoolBlock>(blocks: readonly B[], query: string) {
  const q = query.normalize('NFC').trim().toLowerCase();
  const hit = (b: B) =>
    !q ||
    b.title.toLowerCase().includes(q) ||
    b.id.toLowerCase().includes(q) ||
    (b.body ?? '').toLowerCase().includes(q);
  return PROMPT_CATEGORIES.map((category) => ({
    category,
    blocks: blocks
      .filter((b) => b.category === category && hit(b))
      .sort((a, b) => a.title.localeCompare(b.title)),
  })).filter((g) => g.blocks.length);
}

export const sameDraft = (
  a: { blocks: readonly string[]; order_mode: string; variables: Readonly<Record<string, string>> },
  b: { blocks: readonly string[]; order_mode: string; variables: Readonly<Record<string, string>> },
) =>
  a.order_mode === b.order_mode &&
  JSON.stringify(displayOrder(a.blocks, a.order_mode as OrderMode)) ===
    JSON.stringify(displayOrder(b.blocks, b.order_mode as OrderMode)) &&
  JSON.stringify(Object.entries(a.variables).sort()) ===
    JSON.stringify(Object.entries(b.variables).sort());
