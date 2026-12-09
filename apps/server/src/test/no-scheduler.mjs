// Preloaded (`node --import tsx --import <this file> src/main.ts`) by the child-process boot tests on PostgreSQL
// (db/boot-process.test.ts). Scheduler.start() reads the audit log with json_extract (jobs/run.ts), which the SQL port of
// M11.2 has not reached, so on PostgreSQL the server cannot finish its boot; those tests are about the storage boot, not
// the jobs. Delete this file and its use there when jobs/run.ts is portable.
const { Scheduler } = await import(new URL('../jobs/scheduler.ts', import.meta.url).href);
Scheduler.prototype.start = async () => {};
