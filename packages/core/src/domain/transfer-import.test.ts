import { describe, expect, it } from 'vitest';
import { newId } from '../ids.js';
import { TransferImportBody, TransferImportOptions } from './transfer-import.js';

const file = new File(['x'], 'a.zip');

describe('TransferImportBody', () => {
  it('defaults to a dry run with no decisions', () => {
    const r = TransferImportBody.parse({ file });
    expect(r.dry_run).toBe('true');
    expect(r.options).toEqual({ decisions: {}, readings: 'import' });
  });

  it('parses the options text with the strict schema', () => {
    const id = newId();
    const into = newId();
    const r = TransferImportBody.parse({
      file,
      dry_run: 'false',
      options: JSON.stringify({
        decisions: { [id]: { action: 'merge', into }, [newId()]: { action: 'skip' } },
        readings: 'skip',
      }),
    });
    expect(r.options.decisions[id]).toEqual({ action: 'merge', into, prefer: 'mine' });
    expect(r.options.readings).toBe('skip');
  });

  it('refuses unknown keys, bad JSON, a bad action and a dry_run that is not true or false', () => {
    const bad = (options: string) => TransferImportBody.safeParse({ file, options }).success;
    expect(bad('{"nope":1}')).toBe(false);
    expect(bad('{')).toBe(false);
    expect(bad(JSON.stringify({ decisions: { [newId()]: { action: 'merge' } } }))).toBe(false);
    expect(bad(JSON.stringify({ decisions: { [newId()]: { action: 'skip', name: 'x' } } }))).toBe(
      false,
    );
    expect(TransferImportBody.safeParse({ file, dry_run: 'yes' }).success).toBe(false);
    expect(TransferImportBody.safeParse({ file, extra: 1 }).success).toBe(false);
  });

  it('keeps the input type of decisions optional', () => {
    const o: TransferImportOptions = { readings: 'skip' };
    expect(TransferImportOptions.parse(o).decisions).toEqual({});
  });
});
