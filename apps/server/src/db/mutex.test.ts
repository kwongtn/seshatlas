import { describe, expect, it } from 'vitest';
import { Gate, TxScope } from './mutex.js';

describe('Gate', () => {
  it('is taken at once when free and refuses a second taker', () => {
    const gate = new Gate();
    expect(gate.tryTake()).toBe(true);
    expect(gate.tryTake()).toBe(false);
    gate.release();
    expect(gate.held).toBe(false);
    expect(gate.tryTake()).toBe(true);
  });

  it('grants in arrival order and hands over without a gap (no barging)', async () => {
    const gate = new Gate();
    const order: number[] = [];
    gate.tryTake();
    const waiters = [1, 2, 3].map((n) => gate.wait().then(() => order.push(n)));
    expect(gate.waiting).toBe(3);

    gate.release(); // to 1
    // a newcomer between the release and the waiter's turn finds the gate still held
    expect(gate.tryTake()).toBe(false);
    await waiters[0];
    expect(order).toEqual([1]);
    gate.release(); // to 2
    gate.release(); // to 3
    await Promise.all(waiters);
    expect(order).toEqual([1, 2, 3]);
    gate.release();
    expect(gate.held).toBe(false);
    expect(gate.waiting).toBe(0);
  });

  it('keeps the order over a long queue that drains while it grows', async () => {
    const gate = new Gate();
    const order: number[] = [];
    gate.tryTake();
    const all: Promise<void>[] = [];
    const join = (n: number) =>
      all.push(
        gate.wait().then(() => {
          order.push(n);
          if (n < 5000 && n % 2 === 0) join(n + 5000); // late arrivals go to the back
          gate.release();
        }),
      );
    for (let n = 0; n < 5000; n++) join(n);
    gate.release();
    while (order.length < 7500) await Promise.all(all);
    expect(order.slice(0, 5000)).toEqual(Array.from({ length: 5000 }, (_, n) => n));
    expect(order.slice(5000)).toEqual(Array.from({ length: 2500 }, (_, n) => 5000 + 2 * n));
    expect(gate.held).toBe(false);
  });
});

describe('TxScope', () => {
  it('does not commit a transaction whose savepoint could not be rolled back', async () => {
    const said: string[] = [];
    const scope = new TxScope<null>({
      kind: 'pg',
      begin: () => null,
      commit: () => {
        said.push('commit');
      },
      rollback: () => {
        said.push('rollback');
      },
      savepoint: () => {},
      release: () => {},
      rollbackTo: () => {
        throw new Error('connection lost');
      },
      mapError: (e) => e,
    });
    const ended = await scope
      .tx(undefined, async (outer) => {
        // the inner failure is swallowed, and its writes are still in the transaction
        await scope
          .tx(outer, async () => {
            throw new Error('inner');
          })
          .catch(() => undefined);
      })
      .catch((e: unknown) => e);
    expect(ended).toMatchObject({ kind: 'misuse', code: 'TX_ABORTED' });
    expect(said).toEqual(['rollback']);
  });
});
