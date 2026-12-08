// The cross-user seed (MU.0b, docs/ideas/multi-user.md 5.1): one account holds one of EVERYTHING that is reachable through the
// API or the stores, and every text field carries a canary `CANARY_<table>_<field>_<TAG>` that a grep can find in any response,
// file or database dump. `TAG` is `A` or `B`; the matrix seeds both accounts with the same shape, so a leak in either direction
// is visible. Nothing here is random: every value is a literal or a function of the tag.
import { newId, type ReadingDetail, type SessionInfo, type Settings } from '@seshatlas/core';
import sharp from 'sharp';
import { auditEvents, interpretations } from '../../db/schema.js';
import { ALL_SCOPES, localToken, pasteBack, rpc } from '../../mcp/testing.js';
import {
  authorize,
  connect,
  type Granted,
  pkce,
  register,
  requestId,
} from '../../oauth/testing.js';
import type { TestClient, TestServer } from '../harness.js';
import { PASSPHRASE, threeCard } from '../harness.js';

export type Tag = 'A' | 'B';

/** `CANARY_<table>_<field>_<tag>`: unique per table and field, and per account. */
export const canary = (table: string, field: string, tag: Tag) => `CANARY_${table}_${field}_${tag}`;

/** Every id the seed made, by name. All are valid ids of their route (UUIDs unless `unknown` says otherwise). */
export interface SeedIds {
  reading: string;
  /** A reading that mentions `entity` and has the client as querent. */
  reading_client: string;
  /** A `kind: 'session'` reading of the client. */
  reading_session: string;
  /** A reading in the trash (restore, purge). */
  reading_trashed: string;
  interp_accepted: string;
  interp_pending: string;
  /** A second accepted interpretation (delete, restore, patch). */
  interp_manual: string;
  /** An interpretation in the trash (restore). */
  interp_trashed: string;
  prediction: string;
  /** An open prediction with a check-in date (open loops, the ICS feed). */
  prediction_open: string;
  followup: string;
  followup_trashed: string;
  entity: string;
  /** The target of the link. */
  entity_target: string;
  /** An entity in the trash (restore, purge). */
  entity_trashed: string;
  client: string;
  story: string;
  story_trashed: string;
  attachment: string;
  /** An attachment in the trash (restore). */
  attachment_trashed: string;
  annotation: string;
  annotation_trashed: string;
  /** The prompt block and template the person wrote. */
  block: string;
  template: string;
  /** The public id of A's second (non-current) session. */
  session: string;
  report: string;
  case: string;
  case_trashed: string;
  /** The id of a local-token app and the OAuth app. */
  app_pat: string;
  app_oauth: string;
  /** An authorization request nobody has decided. */
  oauth_request: string;
  /** A dynamically registered client nobody has approved yet (no owner). */
  app_pending: string;
  permission_request: string;
  export_record: string;
  snapshot: string;
  audit: string;
}

export interface Seeded {
  tag: Tag;
  client: TestClient;
  userId: string;
  ids: SeedIds;
  /** The ids a recipe may replace with an unknown one of the same shape; defaults to a fresh UUID. */
  unknown: Partial<Record<keyof SeedIds, string>>;
  /** Values that are not ids: what to search for, what to type. */
  v: {
    tag_name: string;
    ics_token: string;
    deck_id: string;
    card_key: string;
    consent_text_version: number;
    revision: number;
    case_revision: number;
    /** A day on which only this account has a reading (the other account's days differ), and the day of its client's reading. */
    own_day: string;
    client_day: string;
  };
  /** Every canary this account wrote (a leak of any of them is a leak). */
  canaries: string[];
  tokens: {
    /** A personal access token with every grantable scope. */
    pat: string;
    /** A personal access token holding only `packs:read` (to leave a permission request). */
    pat_narrow: string;
    oauth: Granted;
  };
}

const DECK = 'rws-1909';
const CARD = 'major-00';

/** Three distinct photos: attachments are content-addressed, so two accounts must not upload the same bytes. */
const photo = (tag: Tag, n: number) =>
  sharp({
    create: {
      width: 24 + n + (tag === 'A' ? 0 : 7),
      height: 16 + n * 3,
      channels: 3,
      background:
        tag === 'A' ? { r: 200, g: 40 + n * 20, b: 50 } : { r: 30, g: 60 + n * 20, b: 190 },
    },
  })
    .png()
    .toBuffer();

const form = (bytes: Uint8Array, fields: Record<string, string> = {}) => {
  const f = new FormData();
  f.set('file', new File([bytes as Uint8Array<ArrayBuffer>], 'photo.png', { type: 'image/png' }));
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

/** Seeds one of everything for `client` (logged in as the account `userId`). */
export async function seedUser(
  srv: TestServer,
  client: TestClient,
  userId: string,
  tag: Tag,
): Promise<Seeded> {
  const c = client;
  const k = (table: string, field: string) => canary(table, field, tag);
  const canaries: string[] = [];
  const mark = <T extends string>(s: T): T => {
    canaries.push(s);
    return s;
  };
  const cn = (table: string, field: string) => mark(k(table, field));
  const db = srv.ctx.db;
  const day = (n: number) => `2026-10-${String(n).padStart(2, '0')}`;

  // ---- settings: profile text, saved filter, professional switch with a disclaimer ----
  const cur = await c.ok<Settings & Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _f, providers: _p, updated_at: _u, ...settings } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...settings,
      // the Western timing view is on for both accounts, so its recipe tests the entity guard and not the switch (MM.4a)
      charts: { ...settings.charts, western_timing: { enabled: true } },
      saved_filters: [
        {
          name: cn('settings', 'saved_filter_name'),
          filter: { q: cn('settings', 'saved_filter_q') },
        },
      ],
      professional: {
        enabled: true,
        practitioner_name: cn('settings', 'practitioner_name'),
        disclaimers: [
          {
            id: 'not-advice',
            title: cn('settings', 'disclaimer_title'),
            body: cn('settings', 'disclaimer_body'),
            in_reports: true,
          },
        ],
      },
    }),
  );

  // ---- entities: a person, a link target, a trashed one, a client with M9 fields and a consent ----
  const person = (body: Record<string, unknown>) =>
    c.ok<{ id: string }>(c.post('/api/entities', { type: 'person', ...body }), 201);
  const entity = await person({
    name: cn('entities', 'name'),
    aliases: [cn('entity_aliases', 'alias')],
    relationship: cn('entities', 'relationship'),
    summary: cn('entities', 'summary'),
    pseudonym: cn('entities', 'pseudonym'),
    birth: {
      calendar: 'solar',
      datetime: '1990-05-17T08:30:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      location: { name: cn('entities', 'birth_location'), lat: 3.139, lon: 101.6869 },
      time_known: 'exact',
      source: cn('entities', 'birth_source'),
    },
    gender: 'female',
    // a spelling for numerology (MM.3c): the other account must never read it, in any response
    spellings: { latin: cn('entities', 'spellings') },
  });
  const target = await person({
    name: cn('entities', 'name_target'),
    pseudonym: cn('entities', 'pseudonym_target'),
    summary: cn('entities', 'summary_target'),
  });
  const trashedEntity = await person({
    name: cn('entities', 'name_trashed'),
    pseudonym: cn('entities', 'pseudonym_trashed'),
  });
  await c.ok(c.delete(`/api/entities/${trashedEntity.id}`));
  const text = await c.ok<{ version: number }>(
    c.post('/api/consent-texts', {
      title: cn('consent_texts', 'title'),
      body: cn('consent_texts', 'body'),
    }),
    201,
  );
  // A writes a second consent text, B does not: version 2 is a value only A owns, so an attack that names it tests something.
  const text2 =
    tag === 'A'
      ? await c.ok<{ version: number }>(
          c.post('/api/consent-texts', {
            title: `${k('consent_texts', 'title')}_v2`,
            body: `${k('consent_texts', 'body')}_v2`,
          }),
          201,
        )
      : text;
  if (tag === 'A')
    canaries.push(`${k('consent_texts', 'title')}_v2`, `${k('consent_texts', 'body')}_v2`);
  const client_ = await person({
    name: cn('entities', 'name_client'),
    pseudonym: cn('entities', 'pseudonym_client'),
    is_client: true,
    client: {
      contact: cn('entities', 'client_contact'),
      preferred_language: 'en',
      intake_notes: cn('entities', 'client_intake_notes'),
      referral_source: cn('entities', 'client_referral_source'),
      purge_after_months: 1, // last contact in September: the client is due for review (retention)
    },
  });
  await c.ok(
    c.post(`/api/entities/${client_.id}/consent`, {
      llm_export: true,
      redaction_min: 'pseudonymize',
      note: cn('consent_records', 'note'),
      text_version: text2.version,
      channel: 'in_person',
    }),
    201,
  );
  const story = await c.ok<{ id: string }>(
    c.post(`/api/entities/${entity.id}/stories`, {
      date: day(3),
      text: cn('entity_stories', 'text'),
      tags: [cn('entity_stories', 'tag').toLowerCase()],
    }),
    201,
  );
  canaries.push(k('entity_stories', 'tag').toLowerCase());
  const storyTrashed = await c.ok<{ id: string }>(
    c.post(`/api/entities/${entity.id}/stories`, {
      date: day(4),
      text: `${k('entity_stories', 'text')}_trashed`,
      tags: [],
    }),
    201,
  );
  canaries.push(`${k('entity_stories', 'text')}_trashed`);
  await c.ok(c.delete(`/api/stories/${storyTrashed.id}`));
  await c.ok(
    c.put(`/api/entities/${entity.id}/links`, {
      links: [
        {
          entity_id: target.id,
          relation: cn('entity_links', 'relation'),
          note: cn('entity_links', 'note'),
        },
      ],
    }),
  );

  // ---- readings: a plain one with a mention, a client one, a session, a trashed one ----
  const reading = (over: Record<string, unknown>) =>
    c.ok<ReadingDetail>(c.post('/api/readings', threeCard(over)), 201);
  // Each account has days the other has not: a calendar or a history that leaks shows a day nobody else wrote.
  const ownDay = tag === 'A' ? '2026-09-11' : '2026-09-12';
  const clientDay = tag === 'A' ? '2026-09-20' : '2026-09-21';
  const r1 = await reading({
    occurred_at: `${ownDay}T10:00:00+08:00`,
    question: cn('readings', 'question'),
    context_notes: cn('readings', 'context_notes'),
    tags: [cn('tags', 'name').toLowerCase()],
    mentions: [entity.id],
    location: { name: cn('readings', 'location'), lat: 3.139, lon: 101.6869 },
    placements: threeCard().placements.map((p, i) =>
      i === 0 ? { ...p, note: cn('placements', 'note') } : p,
    ),
  });
  canaries.push(k('tags', 'name').toLowerCase());
  const rClient = await reading({
    occurred_at: `${clientDay}T10:00:00+08:00`,
    question: `${k('readings', 'question')}_client`,
    context_notes: `${k('readings', 'context_notes')}_client`,
    querent: { type: 'entity', id: client_.id },
  });
  canaries.push(`${k('readings', 'question')}_client`, `${k('readings', 'context_notes')}_client`);
  const rSession = await reading({
    kind: 'session',
    question: `${k('readings', 'question')}_session`,
    querent: { type: 'entity', id: client_.id },
    session: {
      duration_min: 45,
      mode: 'online',
      fee: 123.45,
      currency: 'MYR',
      booking_ref: cn('readings', 'session_booking_ref'),
      client_visible_summary: cn('readings', 'session_client_visible_summary'),
    },
  });
  canaries.push(`${k('readings', 'question')}_session`);
  const rTrash = await reading({ question: `${k('readings', 'question')}_trashed` });
  canaries.push(`${k('readings', 'question')}_trashed`);
  await c.ok(c.delete(`/api/readings/${rTrash.reading.id}`));
  // a revision of r1: a core edit
  await c.ok(
    c.patch(`/api/readings/${r1.reading.id}`, {
      question: `${k('readings', 'question')}_edited`,
      expected_revision: 1,
      reason: cn('revisions', 'reason'),
    }),
  );
  canaries.push(`${k('readings', 'question')}_edited`);

  // ---- interpretations: accepted (paste), manual, pending (an agent's), predictions, follow-ups ----
  const accepted = await pasteBack(
    c,
    r1.reading.id,
    `${cn('interpretations', 'body_markdown')} ${k('interpretations', 'body_markdown')}_paste`,
  );
  const manual = await c.ok<{ interpretation: { id: string } }>(
    c.post(`/api/readings/${r1.reading.id}/interpretations`, {
      channel: 'manual',
      body_markdown: `${k('interpretations', 'body_markdown')}_manual`,
    }),
    201,
  );
  const manualTrashed = await c.ok<{ interpretation: { id: string } }>(
    c.post(`/api/readings/${r1.reading.id}/interpretations`, {
      channel: 'manual',
      body_markdown: `${k('interpretations', 'body_markdown')}_trashed`,
    }),
    201,
  );
  canaries.push(
    `${k('interpretations', 'body_markdown')}_paste`,
    `${k('interpretations', 'body_markdown')}_manual`,
    `${k('interpretations', 'body_markdown')}_trashed`,
  );
  await c.ok(c.delete(`/api/interpretations/${manualTrashed.interpretation.id}`));
  const pendingId = newId();
  await db.exec(
    db.insert(interpretations).values({
      id: pendingId,
      reading_id: r1.reading.id,
      reading_revision: 1,
      author: { type: 'llm', name: 'm', provider: 'anthropic', model: 'm1', client_id: null },
      author_type: 'llm',
      provider: 'anthropic',
      channel: 'mcp',
      status: 'pending',
      body_markdown: cn('interpretations', 'body_markdown_pending'),
      language: 'en',
      created_at: '2026-10-31T18:00:00+08:00',
      updated_at: '2026-10-31T18:00:00+08:00',
    }),
  );
  if (tag === 'A')
    // Only A has two waiting interpretations: a count that mixes the accounts shows as 3 for B (whose own count is 1).
    await db.exec(
      db.insert(interpretations).values({
        id: newId(),
        reading_id: r1.reading.id,
        reading_revision: 1,
        author: { type: 'llm', name: 'm', provider: 'anthropic', model: 'm1', client_id: null },
        author_type: 'llm',
        provider: 'anthropic',
        channel: 'mcp',
        status: 'pending',
        body_markdown: `${k('interpretations', 'body_markdown_pending')}_2`,
        language: 'en',
        created_at: '2026-10-31T18:01:00+08:00',
        updated_at: '2026-10-31T18:01:00+08:00',
      }),
    );
  const prediction = await c.ok<{ id: string }>(
    c.post(`/api/interpretations/${accepted.interpretation.id}/predictions`, {
      text: cn('predictions', 'text'),
      horizon: { kind: 'relative', relative: cn('predictions', 'horizon_relative').slice(0, 90) },
      confidence: 0.6,
      check_in_at: '2026-12-01T09:00:00+08:00',
    }),
    201,
  );
  canaries.push(k('predictions', 'horizon_relative').slice(0, 90));
  const predictionOpen = await c.ok<{ id: string }>(
    c.post(`/api/interpretations/${accepted.interpretation.id}/predictions`, {
      text: cn('predictions', 'text_open'),
      horizon: { kind: 'open' },
      confidence: null,
      check_in_at: '2026-11-25T09:00:00+08:00',
    }),
    201,
  );
  const followupTrashed = await c.ok<{ followup: { id: string } }>(
    c.post(`/api/readings/${r1.reading.id}/followups`, {
      outcome: 'unclear',
      text: cn('followups', 'text_trashed'),
    }),
    201,
  );
  await c.ok(c.delete(`/api/followups/${followupTrashed.followup.id}`));
  const followup = await c.ok<{ followup: { id: string } }>(
    c.post(`/api/readings/${r1.reading.id}/followups`, {
      outcome: 'partly',
      text: cn('followups', 'text'),
      prediction_id: prediction.id,
    }),
    201,
  );

  // ---- personal layers: annotation and overlay on the SAME deck and card the shared routes request, a prompt block ----
  const annotation = await c.ok<{ id: string }>(
    c.put('/api/annotations', {
      kind: 'card',
      pack_id: DECK,
      ref: CARD,
      locale: null,
      name: cn('user_annotations', 'name'),
      note: cn('user_annotations', 'note'),
      review: 'needs_review',
      review_note: cn('user_annotations', 'review_note'),
    }),
  );
  await c.ok(
    c.put(`/api/overlays/personal/${DECK}`, {
      locale: 'en',
      cards: {
        [CARD]: {
          keywords: [cn('pack_overlays', 'keyword').toLowerCase()],
          text: cn('pack_overlays', 'text'),
          notes: cn('pack_overlays', 'notes'),
        },
      },
      position_meanings: {},
    }),
  );
  canaries.push(k('pack_overlays', 'keyword').toLowerCase());
  const annotationTrashed = await c.ok<{ id: string }>(
    c.put('/api/annotations', {
      kind: 'card',
      pack_id: DECK,
      ref: 'major-01',
      locale: null,
      name: `${k('user_annotations', 'name')}_trashed`,
      note: `${k('user_annotations', 'note')}_trashed`,
    }),
  );
  canaries.push(
    `${k('user_annotations', 'name')}_trashed`,
    `${k('user_annotations', 'note')}_trashed`,
  );
  await c.ok(c.delete(`/api/annotations/${annotationTrashed.id}`));
  const block = await c.ok<{ id: string }>(
    c.post('/api/prompts/personal/blocks', {
      category: 'persona',
      title: { en: cn('user_prompts', 'block_title') },
      body: { en: cn('user_prompts', 'block_body') },
    }),
    201,
  );
  const template = await c.ok<{ id: string }>(
    c.post('/api/prompts/personal/templates', {
      name: { en: cn('user_prompts', 'template_name') },
      blocks: [block.id],
      order_mode: 'category',
    }),
    201,
  );

  // ---- attachments (photos), a context snapshot, an export record ----
  const attachment = await c.ok<{ id: string }>(
    c.request('POST', `/api/readings/${r1.reading.id}/attachments`, {
      form: form(await photo(tag, 1), { caption: cn('attachments', 'caption') }),
    }),
    201,
  );
  const attachmentTrashed = await c.ok<{ id: string }>(
    c.request('POST', `/api/readings/${r1.reading.id}/attachments`, {
      form: form(await photo(tag, 2), { caption: `${k('attachments', 'caption')}_trashed` }),
    }),
    201,
  );
  canaries.push(`${k('attachments', 'caption')}_trashed`);
  await c.ok(c.delete(`/api/attachments/${attachmentTrashed.id}`));
  const snap = await c.ok<{ items?: { id: string }[]; snapshots?: { id: string }[] }>(
    c.post(`/api/readings/${r1.reading.id}/context/recompute`, {}),
  );
  const exported = await c.ok<{ export_record: { id: string } }>(
    c.post(`/api/readings/${r1.reading.id}/exports`, {
      destination: 'file',
      redaction_profile: 'none',
    }),
    201,
  );

  // ---- a report of the session ----
  const report = await c.ok<{ id: string }>(
    c.post(`/api/readings/${rSession.reading.id}/reports`, {
      interpretation_ids: [],
      include_followups: false,
      include_fee: true,
      disclaimer_ids: ['not-advice'],
    }),
    201,
  );

  // ---- a rectification case with a revision ----
  const rcase = await c.ok<{ id: string }>(
    c.post('/api/rectify/cases', {
      title: cn('rectification_cases', 'title'),
      entity_id: entity.id,
    }),
    201,
  );
  await c.ok(
    c.patch(`/api/rectify/cases/${rcase.id}`, { notes: cn('rectification_cases', 'notes') }),
  );
  await c.ok(c.post(`/api/rectify/cases/${rcase.id}/revisions`, { reason: 'manual' }), 201);
  const caseTrashed = await c.ok<{ id: string }>(
    c.post('/api/rectify/cases', { title: `${k('rectification_cases', 'title')}_trashed` }),
    201,
  );
  canaries.push(`${k('rectification_cases', 'title')}_trashed`);
  await c.ok(c.delete(`/api/rectify/cases/${caseTrashed.id}`));

  // ---- an ICS feed, a second session, an audit row ----
  const feed = await c.ok<{ url: string | null }>(c.post('/api/settings/ics-feed'));
  const icsToken = new URL(feed.url ?? '', 'http://localhost').searchParams.get('token') ?? '';
  if (tag === 'A') {
    // the first account's second session is a real login (two accounts exist here, so the username is required)
    const second = srv.newClient();
    await second.get('/api/session');
    await second.ok<SessionInfo>(
      second.post('/api/login', { username: 'ada', passphrase: PASSPHRASE }),
    );
  } else await srv.addSession(userId);
  canaries.push(icsToken);
  const sessionList = await c.ok<{ items: { id: string; current: boolean }[] }>(
    c.get('/api/sessions'),
  );
  const otherSession = sessionList.items.find((s) => !s.current)?.id ?? '';
  const auditId = newId();
  await db.exec(
    db.insert(auditEvents).values({
      id: auditId,
      user_id: userId,
      actor: 'user',
      action: 'seed.note',
      target_type: 'reading',
      target_id: r1.reading.id,
      details: { note: cn('audit_events', 'details') },
      created_at: '2026-10-31T18:00:00+08:00',
    }),
  );

  // ---- OAuth and MCP: a personal access token with every scope, a narrow one, a connected app, an open request ----
  const pat = await localToken(c, { name: cn('oauth_clients', 'name_pat'), scopes: ALL_SCOPES });
  const narrow = await localToken(c, {
    name: `${k('oauth_clients', 'name_pat')}_narrow`,
    scopes: ['packs:read'],
  });
  canaries.push(`${k('oauth_clients', 'name_pat')}_narrow`);
  const oauth = await connect(srv, c, { name: cn('oauth_clients', 'name_oauth') });
  canaries.push(pat.token, narrow.token, oauth.access_token, oauth.refresh_token);
  // an authorization request that nobody has decided
  const reg = (await (
    await register(srv.app, { client_name: cn('oauth_clients', 'name_pending') })
  ).json()) as {
    client_id: string;
  };
  const { challenge } = pkce();
  const auth = await authorize(srv.app, { client_id: reg.client_id, state: 'st', challenge });
  const openRequest = requestId(auth);
  // the owner has opened the consent page (that is what binds a request to a session once MU.4 lands)
  await c.ok(c.get(`/api/oauth/requests/${openRequest}`));
  // a refused call leaves a permission request: the narrow token asks for a reading
  await rpc(srv.app, narrow.token, 'tools/call', {
    name: 'get_reading',
    arguments: { reading_id: r1.reading.id },
  });
  // only A is refused a second time (another missing scope): a count that mixes the accounts shows as 3 for B (whose own is 1)
  if (tag === 'A')
    await rpc(srv.app, narrow.token, 'tools/call', { name: 'list_entities', arguments: {} });
  const perms = await c.ok<{ items: { id: string }[] }>(c.get('/api/permission-requests'));

  const ids: SeedIds = {
    reading: r1.reading.id,
    reading_client: rClient.reading.id,
    reading_session: rSession.reading.id,
    reading_trashed: rTrash.reading.id,
    interp_accepted: accepted.interpretation.id,
    interp_pending: pendingId,
    interp_manual: manual.interpretation.id,
    interp_trashed: manualTrashed.interpretation.id,
    prediction: prediction.id,
    prediction_open: predictionOpen.id,
    followup: followup.followup.id,
    followup_trashed: followupTrashed.followup.id,
    entity: entity.id,
    entity_target: target.id,
    entity_trashed: trashedEntity.id,
    client: client_.id,
    story: story.id,
    story_trashed: storyTrashed.id,
    attachment: attachment.id,
    attachment_trashed: attachmentTrashed.id,
    annotation: annotation.id,
    annotation_trashed: annotationTrashed.id,
    block: block.id,
    template: template.id,
    session: otherSession,
    report: report.id,
    case: rcase.id,
    case_trashed: caseTrashed.id,
    app_pat: pat.id,
    app_oauth: oauth.client_id,
    oauth_request: openRequest,
    app_pending: reg.client_id,
    permission_request: perms.items[0]?.id ?? '',
    export_record: exported.export_record.id,
    snapshot: snap.items?.[0]?.id ?? snap.snapshots?.[0]?.id ?? '',
    audit: auditId,
  };
  return {
    tag,
    client,
    userId,
    ids,
    // The ids that are not UUIDs: an unknown one of the same shape (the route would refuse a malformed one with 422).
    unknown: {
      block: 'persona.my-00000000',
      template: 'tpl.my-00000000',
      session: '0'.repeat(32),
      app_pat: `mcp_${'A'.repeat(22)}`,
      app_oauth: `mcp_${'B'.repeat(22)}`,
      oauth_request: `req_${'A'.repeat(43)}`,
      app_pending: `mcp_${'C'.repeat(22)}`,
    },
    v: {
      tag_name: k('tags', 'name').toLowerCase(),
      ics_token: icsToken,
      deck_id: DECK,
      card_key: CARD,
      consent_text_version: text2.version,
      revision: 1,
      case_revision: 1,
      own_day: ownDay,
      client_day: clientDay,
    },
    canaries,
    tokens: { pat: pat.token, pat_narrow: narrow.token, oauth },
  };
}
