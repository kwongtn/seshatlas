// The roles job (deploy/postgres-init, ADR-0153) keeps the two role passwords out of the process list and out of the server log.
// What a test can see of that without a server is here: where the passwords are read and what roles.sql switches off before the
// first statement that holds one. That it works against a real PostgreSQL 19 (a lock wait, a server that logs every statement) is
// tls-roles.test.ts, which needs a container.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(import.meta.dirname, '../../../../deploy/postgres-init');
const script = readFileSync(join(DIR, 'apply-roles.sh'), 'utf8');
const roles = readFileSync(join(DIR, 'roles.sql'), 'utf8');

/** The lines of a script that are not comments. */
const code = (text: string) => text.split('\n').filter((l) => !/^\s*(#|--)/.test(l));

describe('the roles job and the passwords', () => {
  it('apply-roles.sh gives psql no password in an argument: psql reads the files itself', () => {
    const lines = code(script).join('\n');
    expect(lines).not.toMatch(/\s-v\s*\S*password/i);
    expect(lines).not.toMatch(/--set\b/);
    // single quotes: the shell expands nothing, psql runs the command in backquotes and the shell it starts expands SECRETS_DIR
    for (const who of ['owner', 'app'])
      expect(lines).toContain(
        `-c '\\set ${who}_password \`tr -d "\\r\\n" < "$SECRETS_DIR/database_${who}_password"\`'`,
      );
    expect(lines).toContain('export SECRETS_DIR');
  });

  it('roles.sql switches off everything that writes a statement down before the first statement that holds a password', () => {
    const lines = code(roles);
    const firstPassword = lines.findIndex((l) => /:'(owner|app)_password'/.test(l));
    expect(firstPassword).toBeGreaterThan(0);
    for (const set of [
      'log_min_error_statement = panic',
      'log_lock_waits = off',
      "log_statement = 'none'",
      'log_min_duration_statement = -1',
      'log_min_duration_sample = -1',
      'log_transaction_sample_rate = 0',
      'debug_print_parse = off',
      'debug_print_raw_parse = off',
      'debug_print_rewritten = off',
      'debug_print_plan = off',
      'track_activities = off',
    ]) {
      const at = lines.findIndex((l) => l.trim() === `SET ${set};`);
      expect(at, set).toBeGreaterThanOrEqual(0);
      expect(at, set).toBeLessThan(firstPassword);
    }
  });
});
