// Run by db/boot-process.test.ts as a process of its own: seshatctl's way in (lib.ts openDataDir) on the storage its
// environment names. Prints what it got, or `ErrorName: message` on stderr with exit 1.
import { closeDataDir, openDataDir } from '../lib.js';

try {
  const app = await openDataDir(process.argv[2] ?? '');
  console.log(JSON.stringify({ ok: true, kind: app.db.kind }));
  await closeDataDir(app);
} catch (e) {
  console.error(`${(e as Error).name}: ${(e as Error).message}`);
  process.exit(1);
}
