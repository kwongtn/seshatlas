// Adds an account straight to a stopped-or-running server's database, for the e2e suite only: the invitation flow (MU.2) is
// not the subject of these tests. Same rows `createUser` writes (users, settings), the settings copied from the first account
// with the new name. Run by `addAccount` in mu.ts; the passphrase comes in the environment, never in argv.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [repo, dataDir, name, username, role, id] = process.argv.slice(2);
const require = createRequire(join(repo, 'apps/server/package.json'));
const Database = require('better-sqlite3');
const { hash } = require('@node-rs/argon2');

const db = new Database(join(dataDir, 'db.sqlite'));
db.pragma('busy_timeout = 5000');
const first = db
  .prepare(
    'SELECT s.data FROM settings s JOIN users u ON u.id = s.user_id ORDER BY u.created_at LIMIT 1',
  )
  .get();
const data = JSON.parse(first.data);
data.name = name;
const now = new Date().toISOString();
const passphrase_hash = await hash((process.env.MU_PASSPHRASE ?? '').normalize('NFC'));
db.transaction(() => {
  db.prepare(
    'INSERT INTO users (id, passphrase_hash, role, status, username, username_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(id, passphrase_hash, role, 'active', username, username, now, now);
  db.prepare(
    'INSERT INTO settings (user_id, data, ics_feed_id, updated_at) VALUES (?, ?, NULL, ?)',
  ).run(id, JSON.stringify(data), now);
})();
db.close();
