import { describe, expect, it } from 'vitest';
import { Gate, type TxOps, TxScope } from './mutex.js';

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
      lock: () => {},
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

/** A `TxOps` that writes down what the scope asks of it, in order. */
function recorder(extra: Partial<TxOps<null>> = {}) {
  const log: string[] = [];
  const ops: TxOps<null> = {
    kind: 'pg',
    begin: (readOnly) => {
      log.push(readOnly ? 'begin:ro' : 'begin');
      return null;
    },
    lock: (_s, names) => {
      log.push(`lock:${names.join(',')}`);
    },
    commit: () => {
      log.push('commit');
    },
    rollback: () => {
      log.push('rollback');
    },
    savepoint: (_s, depth) => {
      log.push(`savepoint:${depth}`);
    },
    release: (_s, depth) => {
      log.push(`release:${depth}`);
    },
    rollbackTo: (_s, depth) => {
      log.push(`rollbackTo:${depth}`);
    },
    mapError: (e) => e,
    ...extra,
  };
  return { ops, log, scope: new TxScope<null>(ops) };
}
const rejected = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );

describe('TxScope: the lock option (ADR-0149)', () => {
  it('takes the locks right after BEGIN and before the body, each once, in the fixed order', async () => {
    const { log, scope } = recorder();
    await scope.tx(
      undefined,
      async () => {
        log.push('body');
      },
      { lock: ['admins', 'setup', 'admins'] },
    );
    expect(log).toEqual(['begin', 'lock:setup,admins', 'body', 'commit']);
  });

  it('a single name works, and no name (or an empty list) asks for nothing', async () => {
    const { log, scope } = recorder();
    await scope.tx(undefined, async () => undefined, { lock: 'admins' });
    await scope.tx(undefined, async () => undefined, { lock: [] });
    await scope.tx(undefined, async () => undefined);
    expect(log).toEqual(['begin', 'lock:admins', 'commit', 'begin', 'commit', 'begin', 'commit']);
  });

  it('a lock on a nested transaction is refused (IN_TX) before anything is sent: only the outermost one takes locks', async () => {
    const { log, scope } = recorder();
    let refused: unknown;
    await scope.tx(undefined, async (outer) => {
      refused = await rejected(
        scope.tx(
          outer,
          async () => {
            log.push('inner');
          },
          { lock: 'setup' },
        ),
      );
      // refusing is not a failed statement, and no name asks for nothing: the outer transaction goes on
      await scope.tx(outer, async () => undefined, { lock: [] });
    });
    expect(refused).toMatchObject({ kind: 'misuse', code: 'IN_TX' });
    expect(log).toEqual(['begin', 'savepoint:1', 'release:1', 'commit']);
  });

  it('a lock that fails rolls the transaction back, never runs the body, and frees the gate', async () => {
    const { log, scope } = recorder({
      lock: () => {
        throw new Error('driver says no');
      },
      mapError: (e) => new Error(`mapped: ${(e as Error).message}`),
    });
    let ran = false;
    const e = await rejected(
      scope.tx(
        undefined,
        async () => {
          ran = true;
        },
        { lock: 'admins' },
      ),
    );
    expect(e).toMatchObject({ message: 'mapped: driver says no' });
    expect(ran).toBe(false);
    expect(log).toEqual(['begin', 'rollback']);
    // the gate is free: the next transaction starts at once
    await scope.tx(undefined, async () => undefined);
    expect(log).toEqual(['begin', 'rollback', 'begin', 'commit']);
  });

  it('the body does not start on a transaction that the watchdog ended while the lock was awaited', async () => {
    const waited = recorder({
      lock: async () => {
        await new Promise((resolve) => setTimeout(resolve, 80));
      },
    });
    // the watchdog reports the wait at 20 ms; the lock is granted at 80 ms, when the transaction is long gone
    const scope = new TxScope<null>(waited.ops, { txFailMs: 20 });
    let ran = false;
    const e = await rejected(
      scope.tx(
        undefined,
        async () => {
          ran = true;
        },
        { lock: 'admins' },
      ),
    );
    expect(e).toMatchObject({ kind: 'misuse', code: 'TX_HELD_TOO_LONG' });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(ran).toBe(false);
    expect(waited.log).toEqual(['begin', 'rollback']);
  });

  it('a name outside the closed list is a plain error before anything is sent (a typo is not a lock)', async () => {
    const { log, scope } = recorder();
    const e = await rejected(scope.tx(undefined, async () => undefined, { lock: 'nope' as never }));
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toHaveProperty('kind');
    expect(log).toEqual([]);
    await scope.tx(undefined, async () => undefined);
    expect(log).toEqual(['begin', 'commit']);
  });
});

describe('TxScope: the readOnly option (ADR-0149)', () => {
  it('asks the backend for a read-only BEGIN', async () => {
    const { log, scope } = recorder();
    await scope.tx(undefined, async () => undefined, { readOnly: true });
    await scope.tx(undefined, async () => undefined, { readOnly: false });
    expect(log).toEqual(['begin:ro', 'commit', 'begin', 'commit']);
  });

  it('a nested transaction inherits it, and a write transaction cannot be opened inside it', async () => {
    const { log, scope } = recorder();
    let refused: unknown;
    await scope.tx(
      undefined,
      async (outer) => {
        await scope.tx(outer, async () => {
          log.push('inner');
        });
        refused = await rejected(scope.tx(outer, async () => undefined, { readOnly: false }));
        // refusing is not a failed statement: the outer transaction is still alive
        await scope.tx(outer, async () => undefined, { readOnly: true });
      },
      { readOnly: true },
    );
    expect(refused).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
    expect(log).toEqual([
      'begin:ro',
      'savepoint:1',
      'inner',
      'release:1',
      'savepoint:1',
      'release:1',
      'commit',
    ]);
  });

  it('inside a write transaction the option is ignored: a savepoint cannot be downgraded', async () => {
    const { log, scope } = recorder();
    await scope.tx(undefined, async (outer) => {
      await scope.tx(
        outer,
        async (inner) => {
          // still a write transaction: opening a write one inside it is not refused, as it is inside a read-only one
          await scope.tx(inner, async () => undefined, { readOnly: false });
        },
        { readOnly: true },
      );
    });
    expect(log).toEqual([
      'begin',
      'savepoint:1',
      'savepoint:2',
      'release:2',
      'release:1',
      'commit',
    ]);
  });

  it('a lock on a read-only transaction is misuse, written or inherited, and nothing is sent', async () => {
    const top = recorder();
    const written = await rejected(
      top.scope.tx(undefined, async () => undefined, { readOnly: true, lock: 'admins' }),
    );
    expect(written).toMatchObject({ kind: 'misuse', code: 'TX_LOCK_READONLY' });
    expect(top.log).toEqual([]);

    // the combination is refused wherever it is written, also where readOnly alone would be ignored
    const inWrite = recorder();
    let both: unknown;
    await inWrite.scope.tx(undefined, async (outer) => {
      both = await rejected(
        inWrite.scope.tx(outer, async () => undefined, { readOnly: true, lock: 'setup' }),
      );
    });
    expect(both).toMatchObject({ kind: 'misuse', code: 'TX_LOCK_READONLY' });
    expect(inWrite.log).toEqual(['begin', 'commit']);

    // and a nested transaction under a read-only one inherits it, so its lock is refused too
    const inRead = recorder();
    let inherited: unknown;
    await inRead.scope.tx(
      undefined,
      async (outer) => {
        inherited = await rejected(
          inRead.scope.tx(outer, async () => undefined, { lock: 'setup' }),
        );
      },
      { readOnly: true },
    );
    expect(inherited).toMatchObject({ kind: 'misuse', code: 'TX_LOCK_READONLY' });
    expect(inRead.log).toEqual(['begin:ro', 'commit']);
  });
});
