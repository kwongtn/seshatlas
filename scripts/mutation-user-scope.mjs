#!/usr/bin/env node
// Mutation proof of the cross-user matrix (MU.0b, docs/ideas/multi-user.md 5.1.4): remove the user filter from one sampled statement
// at a time and demand that the suite goes red, on the route it should. Nothing is written to the repository: the statement is
// rewritten in memory by a vite plugin (scripts/vitest.mutation.config.mjs). Not part of `pnpm check` (about 10 s per mutation).
//   corepack pnpm mutation:user-scope            run all mutations
//   corepack pnpm mutation:user-scope readings   run those whose id contains "readings"
// Exit 0 when the baseline is green and every mutation is caught; 1 otherwise (a surviving mutation, a stale anchor, a red baseline).
// Every anchor is checked on disk first: a missing file or an anchor that matches 0 or 2+ times is STALE, never SURVIVED (a moved
// file is never transformed, so the suite would stay green). Not caught: a file that exists but the cross-user suite no longer loads.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SERVER = 'apps/server/src/';

const MIRROR_TEST = [
  'with three accounts every person has a folder that holds nothing of the other two, and something of their own',
];

/**
 * `find` must occur exactly once in `file`; `catches` are route keys (test titles) that must be among the failures.
 * Anchors that contain a synchronous Drizzle terminal (`.get()`, `.all()`, `.run()`, `.transaction(`, `$client`), so the M11.0
 * async conversion must re-anchor them: `interpretation-accept` (re-anchored by the M11.0 conversion to `)?.i;`). No other anchor contains one.
 */
export const MUTATIONS = [
  {
    id: 'readings-list',
    what: 'the reading list and search filter lose `r.user_id = ?`',
    file: `${SERVER}readings/list.ts`,
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the anchor is source text, not a template
    find: 'const w: SQL[] = [sql`r.user_id = ${userId}`];',
    replace: 'const w: SQL[] = [sql`1 = 1`];',
    catches: ['GET /api/readings'],
  },
  {
    id: 'entity-by-id',
    what: 'ownEntity() stops comparing the owner',
    file: `${SERVER}entities/store.ts`,
    find: 'if (!row || row.user_id !== uid(req) || (live && row.deleted_at !== null))',
    replace: 'if (!row || (live && row.deleted_at !== null))',
    catches: ['GET /api/entities/:id'],
  },
  {
    id: 'attachment-by-id',
    what: 'ownAttachment() looks the attachment up by id alone',
    file: `${SERVER}attachments/routes.ts`,
    find: '.where(and(eq(attachments.id, id), eq(attachments.user_id, uid(req))))',
    replace: '.where(eq(attachments.id, id))',
    catches: ['GET /api/attachments/:id'],
  },
  {
    id: 'interpretation-accept',
    what: 'the pending-queue lookup (accept, reject) forgets the reading owner',
    file: `${SERVER}mcp/queue.ts`,
    find: '            eq(readings.user_id, userId),\n            isNull(readings.deleted_at),\n          ),\n        ),\n    )\n  )?.i;',
    replace: '            isNull(readings.deleted_at),\n          ),\n        ),\n    )\n  )?.i;',
    catches: ['POST /api/interpretations/:id/accept'],
  },
  {
    id: 'permission-requests',
    what: 'the permission-request list (and grant, deny) loses the owner of the app',
    file: `${SERVER}oauth/permissions.ts`,
    find: '          eq(oauthClients.user_id, userId),\n          gt(permissionRequests.expires_ms, now),',
    replace: '          gt(permissionRequests.expires_ms, now),',
    catches: ['GET /api/permission-requests'],
  },
  {
    id: 'connected-app-own',
    what: 'own() of the connected-app routes accepts any app, whoever owns it',
    file: `${SERVER}oauth/api.ts`,
    find: 'if (!client || client.user_id !== userId)',
    replace: 'if (!client)',
    catches: ['GET /api/connected-apps/:id'],
  },
  {
    id: 'connected-apps-list',
    what: 'the connected-app list loses the owner (MU.4: it used to list every client)',
    file: `${SERVER}oauth/api.ts`,
    find: '.where(eq(oauthClients.user_id, userId))\n            .orderBy(desc(oauthClients.created_ms))',
    replace: '.orderBy(desc(oauthClients.created_ms))',
    catches: ['GET /api/connected-apps'],
  },
  {
    id: 'oauth-request-holder',
    what: 'a consent request is read by any account, not only the one that opened it (MU.4: oauth_requests.user_id)',
    file: `${SERVER}oauth/store.ts`,
    find: '.where(and(eq(oauthRequests.id, id), eq(oauthRequests.user_id, userId)))',
    replace: '.where(and(eq(oauthRequests.id, id)))',
    catches: ['GET /api/oauth/requests/:id'],
  },
  {
    id: 'mcp-get-reading',
    what: 'the MCP reading lookup (get_reading, get_context_bundle, resources) stops comparing the owner',
    file: `${SERVER}mcp/tools-readings.ts`,
    find: "if (!row || row.user_id !== ctx.userId || row.deleted_at !== null) throw notFound('Reading');",
    replace: "if (!row || row.deleted_at !== null) throw notFound('Reading');",
    catches: ['tool get_reading'],
  },
  {
    id: 'sessions-list',
    what: "the session list shows every account's sessions",
    file: `${SERVER}auth/sessions.ts`,
    find: '.where(eq(sessions.user_id, uid(req)))\n          .orderBy(desc(sessions.last_seen_ms))',
    replace: '.orderBy(desc(sessions.last_seen_ms))',
    catches: ['GET /api/sessions'],
  },
  // MU.5a: the per-person mirror (and, through it, "Download my data", which renders the same files).
  {
    id: 'mirror-readings',
    what: "the mirror's reading query stops filtering by the account",
    file: `${SERVER}mirror/export.ts`,
    find: '        .where(eq(readings.user_id, userId))\n        .orderBy(asc(readings.occurred_ms), asc(readings.id))',
    replace: '        .orderBy(asc(readings.occurred_ms), asc(readings.id))',
    catches: MIRROR_TEST,
  },
  {
    id: 'mirror-attachments',
    what: "the mirror's attachment query stops filtering by the account",
    file: `${SERVER}mirror/export.ts`,
    find: '      .where(eq(attachments.user_id, userId))\n      .orderBy(asc(attachments.created_at), asc(attachments.id))',
    replace: '      .orderBy(asc(attachments.created_at), asc(attachments.id))',
    catches: MIRROR_TEST,
  },
  // MU.6b: the by-id helpers of the families the first twelve did not reach (reading by id, the interpretation chain, M9 reports,
  // rectification cases). Each was also run by hand against the matrix before it was added here.
  {
    id: 'reading-by-id',
    what: 'ownReading() stops comparing the owner',
    file: `${SERVER}readings/routes.ts`,
    find: "if (!row || row.user_id !== uid(req) || (live && row.deleted_at !== null))\n    throw notFound('Reading');",
    replace: "if (!row || (live && row.deleted_at !== null))\n    throw notFound('Reading');",
    catches: ['GET /api/readings/:id'],
  },
  {
    id: 'interpretation-chain',
    what: 'liveReadingOf() (the parent check of interpretations, predictions and follow-ups) stops comparing the owner',
    file: `${SERVER}llm/records.ts`,
    find: "if (!r || r.user_id !== uid(req) || r.deleted_at !== null) throw notFound('Reading');",
    replace: "if (!r || r.deleted_at !== null) throw notFound('Reading');",
    catches: ['PATCH /api/interpretations/:id'],
  },
  {
    id: 'report-by-id',
    what: 'ownReport() (M9) stops comparing the owner',
    file: `${SERVER}professional/reports.ts`,
    find: "if (!row || row.user_id !== userId || row.deleted_at !== null) throw notFound('Report');",
    replace: "if (!row || row.deleted_at !== null) throw notFound('Report');",
    catches: ['GET /api/reports/:id'],
  },
  {
    id: 'case-by-id',
    what: 'ownCase() (rectification cases) looks the case up by id alone',
    file: `${SERVER}rectify/store.ts`,
    find: '.where(and(eq(cases.id, id), eq(cases.user_id, uid(req))))',
    replace: '.where(eq(cases.id, id))',
    catches: ['GET /api/rectify/cases/:id'],
  },
  // M11 Tier 2 (T2-E): case trash, restore and purge are claims that no longer go through ownCase, so their own user clauses are anchored here.
  {
    id: 'case-trash-claim',
    what: 'the trash and restore claim (a conditional UPDATE) forgets the owner',
    file: `${SERVER}rectify/case-trash.ts`,
    find: '            eq(cases.user_id, userId),\n            trashed ? isNull(cases.deleted_at) : isNotNull(cases.deleted_at),',
    replace: '            trashed ? isNull(cases.deleted_at) : isNotNull(cases.deleted_at),',
    catches: ['DELETE /api/rectify/cases/:id', 'POST /api/rectify/cases/:id/restore'],
  },
  {
    id: 'case-trash-owner',
    what: 'the trash and restore answer for a case already in that state stops comparing the owner',
    file: `${SERVER}rectify/case-trash.ts`,
    find: "    const row = await caseRow(tx, id);\n    if (!row || row.user_id !== userId) throw notFound('Case');",
    replace: "    const row = await caseRow(tx, id);\n    if (!row) throw notFound('Case');",
    catches: ['DELETE /api/rectify/cases/:id', 'POST /api/rectify/cases/:id/restore'],
  },
  {
    id: 'case-purge-owner',
    what: 'the case purge reads the case by id alone',
    file: `${SERVER}rectify/case-trash.ts`,
    find: "      const row = await caseRow(tx, params.id);\n      if (!row || row.user_id !== userId) throw notFound('Case');",
    replace:
      "      const row = await caseRow(tx, params.id);\n      if (!row) throw notFound('Case');",
    catches: ['POST /api/rectify/cases/:id/purge'],
  },
];

function run(env, outFile) {
  const r = spawnSync(
    'corepack',
    [
      'pnpm',
      'exec',
      'vitest',
      'run',
      '--config',
      'scripts/vitest.mutation.config.mjs',
      '--reporter=json',
      `--outputFile=${outFile}`,
      '--maxWorkers=60%',
    ],
    { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8' },
  );
  let failed = [];
  let total = 0;
  try {
    const report = JSON.parse(readFileSync(outFile, 'utf8'));
    total = report.numTotalTests;
    failed = report.testResults.flatMap((f) =>
      f.assertionResults.filter((a) => a.status === 'failed').map((a) => a.title),
    );
  } catch {
    /* no report: the run crashed before it could write one */
  }
  return { status: r.status, failed, total, log: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/** Why a mutation cannot run (its file is gone, or its anchor does not match exactly once), or undefined. */
export function staleness(m, base = root) {
  const path = join(base, m.file);
  if (!existsSync(path)) return `STALE: ${m.file} does not exist`;
  const hits = readFileSync(path, 'utf8').split(m.find).length - 1;
  if (hits !== 1) return `STALE ANCHOR (matches ${hits} times in ${m.file}, needs exactly 1)`;
  return undefined;
}

function main() {
  const only = process.argv[2];
  const picked = MUTATIONS.filter((x) => !only || x.id.includes(only));
  let bad = 0;
  const live = [];
  for (const m of picked) {
    const stale = staleness(m);
    if (!stale) live.push(m);
    else {
      bad++;
      console.log(
        `FAIL ${m.id}: ${m.what}\n       ${stale}; update scripts/mutation-user-scope.mjs`,
      );
    }
  }
  if (!live.length) process.exit(bad ? 1 : 0);
  const dir = mkdtempSync(join(tmpdir(), 'xu-mutation-'));
  try {
    bad += proof(live, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  process.exit(bad ? 1 : 0);
}

function proof(mutations, dir) {
  let bad = 0;
  const base = run({}, join(dir, 'base.json'));
  if (base.status !== 0 || base.failed.length) {
    console.error(
      `baseline is not green (${base.failed.length} failed of ${base.total}): fix the suite before a mutation means anything`,
    );
    console.error(base.failed.slice(0, 10).join('\n') || base.log.slice(-1500));
    process.exit(1);
  }
  console.log(`baseline: green, ${base.total} tests`);
  for (const m of mutations) {
    const r = run(
      {
        XU_MUTATE_FILE: m.file.slice(SERVER.length),
        XU_MUTATE_FIND: m.find,
        XU_MUTATE_REPLACE: m.replace,
      },
      join(dir, `${m.id}.json`),
    );
    const anchor = /mutation anchor matches (\d+) times/.exec(r.log);
    const named = m.catches.filter((k) => r.failed.includes(k));
    let verdict;
    if (anchor)
      verdict = `STALE ANCHOR (matches ${anchor[1]} times in ${m.file}); update scripts/mutation-user-scope.mjs`;
    else if (r.status === 0 || !r.failed.length) verdict = 'SURVIVED: the suite is still green';
    else if (named.length !== m.catches.length)
      verdict = `caught, but not on ${m.catches.filter((k) => !named.includes(k)).join(', ')} (failed: ${r.failed.slice(0, 5).join('; ')})`;
    else verdict = `caught (${r.failed.length} failing tests, incl. ${named.join(', ')})`;
    const ok = verdict.startsWith('caught (');
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${m.id}: ${m.what}\n       ${verdict}`);
  }
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
