// The PostgreSQL advisory lock keys of Seshatlas (ADR-0143). Each key is the 8 ASCII bytes of a fixed text read as a
// big-endian signed 64-bit integer, so it can never drift: changing a key would let an old and a new server run side by
// side. PostgreSQL scopes advisory locks to the current database, so several Seshatlas databases on one cluster never
// block each other. In `pg_locks` (locktype `advisory`, objsubid 1) a key shows as classid = its high 32 bits and
// objid = its low 32 bits.

const key = (ascii8: string): bigint => Buffer.from(ascii8, 'latin1').readBigInt64BE(0);

/**
 * `SeshMigr` = 6009336169608341362 (classid 1399157608, objid 1298753394). Held by `migratePg` for the whole run with the
 * blocking `pg_advisory_lock`: a second server starting at the same moment WAITS, then finds every migration applied.
 */
export const MIGRATE_LOCK_KEY = key('SeshMigr');

/**
 * `SeshServ` = 6009336169708745334 (classid 1399157608, objid 1399157366). Held for the life of a server process with
 * `pg_try_advisory_lock`: a second server on the same database is REFUSED, because the server keeps state in memory
 * (sessions throttle, scheduler, pack registry) that two processes would not share (ADR-0025).
 */
export const SERVER_LOCK_KEY = key('SeshServ');
