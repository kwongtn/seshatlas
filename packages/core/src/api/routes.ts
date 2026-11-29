// The HTTP API, M1 to M3 (docs/IMPLEMENTATION.md §5.1, ADR-0003). A route not listed here does not exist.
// Keys are `METHOD /api/path/:param`; no two routes of one method can match the same path.
import { z } from 'zod';
import {
  BlockId,
  CanonicalKey,
  CardKey,
  CardRef,
  PackId,
  PackIdOrRef,
  TemplateId,
} from '../domain/common.js';
import {
  CreateEntity,
  CreateStory,
  PatchEntity,
  PatchStory,
  PutEntityLinks,
  RecordConsent,
} from '../domain/entity.js';
import { BundleOptions, ExportRecord } from '../domain/export.js';
import { CreateInterpretation, PatchInterpretation } from '../domain/interpretation.js';
import {
  CreateFollowUp,
  CreatePrediction,
  PatchFollowUp,
  PatchPrediction,
  Prediction,
} from '../domain/prediction.js';
import { CreateReading, PatchReading, Revision } from '../domain/reading.js';
import { ChartSettingsInput, Settings, SettingsInput } from '../domain/settings.js';
import { TransferExportRequest, TransferRelated } from '../domain/transfer.js';
import { TransferImportBody, TransferImportReport } from '../domain/transfer-import.js';
import { Id } from '../ids.js';
import {
  PersonalBlock,
  PersonalBlockInput,
  PersonalDeleteState,
  PersonalKind,
  PersonalPrompts,
  PersonalTemplate,
  PersonalTemplateInput,
} from '../prompts/personal.js';
import { accountRoutes } from './routes-account.js';
import { diagramRoutes } from './routes-diagrams.js';
import { glyphRoutes } from './routes-glyphs.js';
import { instanceRoutes } from './routes-instance.js';
import { mcpRoutes } from './routes-mcp.js';
import { meRoutes } from './routes-me.js';
import { peopleRoutes } from './routes-people.js';
import { professionalRoutes } from './routes-professional.js';
import { rectifyRoutes } from './routes-rectify.js';
import type { RouteKeyPattern, RouteSpec } from './spec.js';
import { AboutInfo } from './views/about.js';
import {
  AnnotationDeleted,
  AnnotationInput,
  AnnotationList,
  AnnotationQuery,
  AnnotationView,
} from './views/annotations.js';
import {
  ChartExportBody,
  ChartSettingsView,
  ChartStylePreviewQuery,
  ContextPreview,
  ContextPreviewQuery,
  EntityChartCopy,
  EntityChartCopyBody,
  EntityCharts,
  EntityChartsQuery,
  EntityTiming,
  EntityTimingQuery,
  ReadingContext,
} from './views/context.js';
import {
  DerivedCharts,
  EntityConsentState,
  EntityDetail,
  EntityDetailQuery,
  EntityListQuery,
  EntityPage,
  EntityPurgeBody,
  EntityPurgePreview,
  EntityPurgePreviewBody,
  EntityPurgeResult,
  EntityStoryView,
  EntitySuggestion,
  EntitySuggestQuery,
  EntityView,
} from './views/entities.js';
import { EphemerisStatus } from './views/ephemeris.js';
import {
  GuideBackgroundView,
  GuideFileParams,
  GuideList,
  GuideScopeParams,
  GuideScopeQuery,
  GuideScopeView,
  GuideTermsView,
} from './views/guides.js';
import { LearnFlow, LearnFlowBody, SkyWindow, SkyWindowRequest } from './views/learn.js';
import {
  BundleRender,
  CreatedInterpretation,
  ExportBody,
  ExportResult,
  FollowUpResult,
  MirrorExportResult,
  OpenLoopPage,
} from './views/llm.js';
import {
  BackupRunResult,
  BackupStatus,
  EntityNames,
  EntityNamesQuery,
  LunarToSolar,
  LunarToSolarQuery,
  RevokedSession,
  RevokedSessions,
  SessionList,
  SessionParams,
} from './views/ops.js';
import {
  DeckDetail,
  DeckSummary,
  ImageQuery,
  InstalledPack,
  MeaningQuery,
  MethodDataView,
  MethodList,
  PackImportBody,
  PackImportResult,
  PersonalOverlay,
  PersonalOverlayInput,
  PromptCatalog,
  ResolvedMeaningView,
  SpreadDetail,
  SpreadQuery,
  SpreadSummary,
} from './views/packs.js';
import {
  AttachmentUploadBody,
  AttachmentView,
  CalendarDays,
  CalendarQuery,
  CardPage,
  CardPageQuery,
  InterpretationView,
  OpenLoopsQuery,
  PurgeBody,
  PurgeResult,
  ReadingDetail,
  ReadingListQuery,
  ReadingPage,
  SearchQuery,
  SearchResult,
  SoftDeleteState,
  TagCount,
} from './views/readings.js';
import {
  ChangePassphraseBody,
  IcsFeed,
  IcsFeedQuery,
  LoginBody,
  SessionInfo,
  SetupBody,
} from './views/session.js';
import { StatsQuery, StatsResult } from './views/stats.js';

const ById = z.strictObject({ id: Id });
const ByRef = z.strictObject({ ref: PackIdOrRef });
const Binary = z.instanceof(Blob);
const read = { auth: 'session', csrf: false } as const;
const write = { auth: 'session', csrf: true } as const;

export const routes = {
  // Session (public)
  'GET /api/session': {
    summary: 'Session state and a CSRF token (pre-session before login).',
    auth: 'public',
    csrf: false,
    response: SessionInfo,
  },
  'POST /api/setup': {
    summary: 'First-run setup: create the user and log in. Only while no user exists.',
    auth: 'public',
    csrf: true,
    body: SetupBody,
    response: SessionInfo,
    status: 201,
    errors: ['SETUP_ALREADY_DONE', 'SETUP_CODE_INVALID'],
  },
  'POST /api/login': {
    summary: 'Log in with the passphrase; rotates the session and CSRF token.',
    auth: 'public',
    csrf: true,
    body: LoginBody,
    response: SessionInfo,
    errors: ['AUTH_FAILED', 'SETUP_REQUIRED'],
  },
  'POST /api/logout': {
    summary: 'Revoke the session.',
    ...write,
    response: SessionInfo,
  },
  'POST /api/session/passphrase': {
    summary:
      'Change the passphrase (needs the current one); revokes every other session and rotates this one.',
    ...write,
    body: ChangePassphraseBody,
    response: SessionInfo,
    errors: ['AUTH_FAILED'],
  },

  'GET /api/about': {
    summary: 'The licence, the source-code link of this server (AGPL section 13) and the build.',
    auth: 'public',
    csrf: false,
    response: AboutInfo,
  },

  // Settings
  'GET /api/settings': { summary: 'The user settings.', ...read, response: Settings },
  // M9: scoped by uid (accepts `professional`)
  'PUT /api/settings': {
    summary: 'Replace the editable settings.',
    ...write,
    body: SettingsInput,
    response: Settings,
  },
  'GET /api/settings/charts': {
    summary:
      'The chart options (ziwei, bazi, western) with every default applied, the keys the person set, and the chart-data pack in use per chart.',
    ...read,
    response: ChartSettingsView,
  },
  'PATCH /api/settings/charts': {
    summary:
      'Merge chart options into the settings (only the keys sent change, null clears one); a school, preset or body id the active chart-data pack lacks is refused; a change makes stored charts stale. Returns the resolved group.',
    ...write,
    body: ChartSettingsInput,
    response: ChartSettingsView,
    errors: ['VALIDATION_FAILED'],
  },
  'GET /api/ephemeris': {
    summary:
      'The ephemeris behind the western chart: backend, Swiss Ephemeris version, whether houses are available, and the optional data files found at boot.',
    ...read,
    access: 'shared',
    response: EphemerisStatus,
  },
  'POST /api/settings/ics-feed': {
    summary: 'Enable the check-in ICS feed, or rotate its token (the old URL stops working).',
    ...write,
    response: IcsFeed,
  },
  'DELETE /api/settings/ics-feed': {
    summary: 'Disable the ICS feed.',
    ...write,
    response: IcsFeed,
  },

  // Packs
  'GET /api/decks': {
    summary: 'Installed decks, every version.',
    ...read,
    response: z.array(DeckSummary),
  },
  'GET /api/decks/:ref': {
    summary:
      'A deck with its orientation model and cards. `ref` may be a bare id (newest version).',
    ...read,
    params: ByRef,
    response: DeckDetail,
  },
  'GET /api/decks/:ref/meanings/:card_key': {
    summary: "A card's resolved meaning with per-field provenance (SPEC §5.7).",
    ...read,
    params: z.strictObject({ ref: PackIdOrRef, card_key: CardKey }),
    query: MeaningQuery,
    response: ResolvedMeaningView,
  },
  'GET /api/decks/:ref/cards/:card_key/image': {
    summary: 'Card image (re-encoded; atlas slices served as single images).',
    ...read,
    access: 'shared',
    params: z.strictObject({ ref: PackIdOrRef, card_key: CardKey }),
    query: ImageQuery,
    response: Binary,
    responseType: 'binary',
  },
  'GET /api/decks/:ref/back-image': {
    summary: 'Card back image.',
    ...read,
    access: 'shared',
    params: ByRef,
    query: ImageQuery,
    response: Binary,
    responseType: 'binary',
  },
  'GET /api/methods': {
    summary: 'Installed method packs (newest enabled version of each).',
    ...read,
    response: MethodList,
  },
  'GET /api/methods/:ref/data': {
    summary:
      "A method pack's data tables, merged (hexagrams and trigrams for iching). ETag and a short private cache.",
    ...read,
    params: ByRef,
    response: MethodDataView,
  },
  'GET /api/spreads': { summary: 'Installed spreads.', ...read, response: z.array(SpreadSummary) },
  'GET /api/spreads/:ref': {
    summary: 'A spread with expanded positions and layout geometry.',
    ...read,
    params: ByRef,
    query: SpreadQuery,
    response: SpreadDetail,
  },
  'GET /api/packs': { summary: 'Every installed pack.', ...read, response: z.array(InstalledPack) },
  // Guide packs (SPEC §6.10, ADR-0079). Reference text: read-only here, no write path, none in MCP.
  'GET /api/guides': {
    summary:
      'Installed guide packs with their scope, locales and review counts, and the active guide per scope.',
    ...read,
    response: GuideList,
  },
  'GET /api/guides/scopes/:scope': {
    summary:
      "The words for one scope in the reader's language, merged: per term id and entry target the active guide answers first, then the built-in guide. ETag.",
    ...read,
    params: GuideScopeParams,
    query: GuideScopeQuery,
    response: GuideScopeView,
  },
  'GET /api/guides/:id/:version/terms/:locale': {
    summary:
      'The validated terms file of one guide in one locale, as installed. ETag per pack and version.',
    ...read,
    access: 'shared',
    params: GuideFileParams,
    response: GuideTermsView,
  },
  'GET /api/guides/:id/:version/background/:locale': {
    summary:
      'The validated background file of one guide in one locale, as installed. ETag per pack and version.',
    ...read,
    access: 'shared',
    params: GuideFileParams,
    response: GuideBackgroundView,
  },
  'POST /api/packs/import': {
    summary:
      "Upload a pack zip: validate, then install atomically. A zip that is a `chart-diagram` pack also needs `ack=true`, the acknowledgement that the importer has the right to use and store it (422 `DIAGRAM_ACK_REQUIRED` without it); the audit event holds the pack id, version, checksum, the credits' licences and uses and `acknowledged: true`.",
    ...write,
    access: 'admin',
    body: PackImportBody,
    bodyType: 'multipart',
    response: PackImportResult,
    status: 201,
    errors: [
      'ADMIN_ONLY',
      'DIAGRAM_ACK_REQUIRED',
      'PACK_INVALID',
      'PACK_CONFLICT',
      'PACK_ALREADY_INSTALLED',
      'UNSUPPORTED_MEDIA_TYPE',
      'DISK_LOW',
    ],
  },
  'GET /api/prompts': {
    summary: 'Prompt blocks and templates from installed prompt packs.',
    ...read,
    response: PromptCatalog,
  },
  'GET /api/prompts/personal': {
    summary:
      'The personal prompt pack `user-prompts`: your blocks and template versions, trashed ones included.',
    ...read,
    response: PersonalPrompts,
  },
  'POST /api/prompts/personal/blocks': {
    summary: 'Create a block in the personal prompt pack (the id is derived from the title).',
    ...write,
    body: PersonalBlockInput,
    response: PersonalBlock,
    status: 201,
    errors: ['VALIDATION_FAILED', 'PAYLOAD_TOO_LARGE'],
  },
  'PUT /api/prompts/personal/blocks/:id': {
    summary: 'Replace one of your blocks. Built-in blocks cannot be edited: duplicate them.',
    ...write,
    params: z.strictObject({ id: BlockId }),
    body: PersonalBlockInput,
    response: PersonalBlock,
    errors: ['NOT_FOUND', 'PAYLOAD_TOO_LARGE'],
  },
  'POST /api/prompts/personal/templates': {
    summary: 'Save a new template (version 1) in the personal prompt pack.',
    ...write,
    body: PersonalTemplateInput,
    response: PersonalTemplate,
    status: 201,
    errors: ['VALIDATION_FAILED', 'PAYLOAD_TOO_LARGE'],
  },
  'PUT /api/prompts/personal/templates/:id': {
    summary:
      'Save the next version of one of your templates; earlier versions stay (exports name them).',
    ...write,
    params: z.strictObject({ id: TemplateId }),
    body: PersonalTemplateInput,
    response: PersonalTemplate,
    errors: ['NOT_FOUND', 'VALIDATION_FAILED', 'PAYLOAD_TOO_LARGE'],
  },
  'DELETE /api/prompts/personal/:kind/:id': {
    summary: 'Move a block, or every version of a template, to the trash (soft delete).',
    ...write,
    params: z.strictObject({ kind: PersonalKind, id: z.string().max(100) }),
    response: PersonalDeleteState,
    errors: ['NOT_FOUND'],
  },
  'POST /api/prompts/personal/:kind/:id/restore': {
    summary: 'Restore a block or template from the trash.',
    ...write,
    params: z.strictObject({ kind: PersonalKind, id: z.string().max(100) }),
    response: PersonalDeleteState,
    errors: ['NOT_FOUND'],
  },
  'GET /api/overlays/personal/:deck_id': {
    summary: 'The personal overlay for a deck (empty until first saved).',
    ...read,
    params: z.strictObject({ deck_id: PackId }),
    response: PersonalOverlay,
  },
  'PUT /api/overlays/personal/:deck_id': {
    summary: 'Replace the personal overlay for a deck.',
    ...write,
    params: z.strictObject({ deck_id: PackId }),
    body: PersonalOverlayInput,
    response: PersonalOverlay,
    errors: ['REFERENCE_INVALID'],
  },

  // Personal annotations (ADR-0043): own wording, note and review flag on any pack content
  'GET /api/annotations': {
    summary:
      'The personal annotations (own wording, notes, review flags), filtered; deleted ones are left out.',
    ...read,
    query: AnnotationQuery,
    response: AnnotationList,
  },
  'PUT /api/annotations': {
    summary:
      'Create or replace the annotation of one (kind, pack, ref, locale); revives a deleted one.',
    ...write,
    body: AnnotationInput,
    response: AnnotationView,
    errors: ['VALIDATION_FAILED'],
  },
  'DELETE /api/annotations/:id': {
    summary: 'Soft-delete an annotation (undo with the restore route).',
    ...write,
    params: ById,
    response: AnnotationDeleted,
    errors: ['NOT_FOUND'],
  },
  'POST /api/annotations/:id/restore': {
    summary: 'Undo a delete: the annotation comes back as it was.',
    ...write,
    params: ById,
    response: AnnotationView,
    errors: ['NOT_FOUND'],
  },

  // Readings
  'GET /api/readings': {
    summary: 'Timeline and filtered list (SPEC §8.5), cursor-paginated.',
    ...read,
    query: ReadingListQuery,
    response: ReadingPage,
  },
  // M9: scoped by uid (`kind: session` with `session`)
  'POST /api/readings': {
    summary: 'Record a reading the person drew. Revision 1.',
    ...write,
    body: CreateReading,
    response: ReadingDetail,
    status: 201,
    errors: ['READING_INVALID', 'REFERENCE_INVALID', 'SESSION_CLIENT_REQUIRED'],
  },
  'GET /api/readings/:id': {
    summary: 'A reading with resolved placements and its accepted interpretations.',
    ...read,
    params: ById,
    response: ReadingDetail,
  },
  // M9: scoped by uid (`kind: session` with `session`)
  'PATCH /api/readings/:id': {
    summary: 'Edit a reading; a core-field change creates a Revision.',
    ...write,
    params: ById,
    body: PatchReading,
    response: ReadingDetail,
    errors: [
      'REVISION_CONFLICT',
      'READING_INVALID',
      'REFERENCE_INVALID',
      'SESSION_CLIENT_REQUIRED',
    ],
  },
  'DELETE /api/readings/:id': {
    summary: 'Move to the trash (soft delete).',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/readings/:id/restore': {
    summary: 'Restore from the trash.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'GET /api/readings/:id/revisions': {
    summary: 'Every revision snapshot, oldest first.',
    ...read,
    params: ById,
    response: z.array(Revision),
  },
  'POST /api/readings/:id/purge': {
    summary: 'Hard-delete a trashed reading and everything attached; writes a tombstone.',
    ...write,
    params: ById,
    body: PurgeBody,
    response: PurgeResult,
    errors: ['READING_NOT_DELETED', 'PURGE_CONFIRMATION_MISMATCH'],
  },

  // Attachments
  'POST /api/readings/:id/attachments': {
    summary: 'Upload a photo: sniffed, re-encoded, EXIF orientation applied, metadata stripped.',
    ...write,
    params: ById,
    body: AttachmentUploadBody,
    bodyType: 'multipart',
    response: AttachmentView,
    status: 201,
    errors: ['UNSUPPORTED_MEDIA_TYPE', 'QUOTA_EXCEEDED', 'DISK_LOW'],
  },
  'GET /api/attachments/:id': {
    summary: 'The stored (re-encoded) file.',
    ...read,
    params: ById,
    response: Binary,
    responseType: 'binary',
  },
  'GET /api/attachments/:id/thumb': {
    summary: 'Thumbnail.',
    ...read,
    params: ById,
    response: Binary,
    responseType: 'binary',
  },
  'DELETE /api/attachments/:id': {
    summary: 'Soft-delete an attachment.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/attachments/:id/restore': {
    summary: 'Restore a soft-deleted attachment.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },

  // Search and browse
  'GET /api/search': {
    summary: 'Full-text search: readings, cards and tags.',
    ...read,
    query: SearchQuery,
    response: SearchResult,
  },
  'GET /api/tags': { summary: 'Tags with usage counts.', ...read, response: z.array(TagCount) },
  'GET /api/cards/:card': {
    summary: 'Card page: meaning with provenance and the readings that contain it.',
    ...read,
    params: z.strictObject({ card: z.union([CanonicalKey, CardRef]) }),
    query: CardPageQuery,
    response: CardPage,
  },
  'GET /api/calendar': {
    summary: 'Readings per local day, for the calendar heatmap.',
    ...read,
    query: CalendarQuery,
    response: CalendarDays,
  },

  // LLM loop (M2)
  'POST /api/readings/:id/bundle-preview': {
    summary: 'Render a bundle for preview. Writes no ExportRecord.',
    ...write,
    params: ById,
    body: BundleOptions,
    response: BundleRender,
    errors: ['REFERENCE_INVALID', 'CONSENT_REQUIRED'],
  },
  'POST /api/readings/:id/exports': {
    summary: 'Render a bundle and record the ExportRecord (clipboard or file).',
    ...write,
    params: ById,
    body: ExportBody,
    response: ExportResult,
    status: 201,
    errors: ['REFERENCE_INVALID', 'CONSENT_REQUIRED'],
  },
  'GET /api/readings/:id/exports': {
    summary: 'Export records of a reading, newest first.',
    ...read,
    params: ById,
    response: z.array(ExportRecord),
  },
  'GET /api/readings/:id/interpretations': {
    summary: 'Accepted interpretations, oldest first.',
    ...read,
    params: ById,
    response: z.array(InterpretationView),
  },
  'POST /api/readings/:id/interpretations': {
    summary: 'Save a written or pasted interpretation (accepted; trailer predictions created).',
    ...write,
    params: ById,
    body: CreateInterpretation,
    response: CreatedInterpretation,
    status: 201,
    errors: ['REFERENCE_INVALID'],
  },
  'PATCH /api/interpretations/:id': {
    summary: 'Rate an interpretation or fix its language; edit the text of your own.',
    ...write,
    params: ById,
    body: PatchInterpretation,
    response: InterpretationView,
    errors: ['INTERPRETATION_IMMUTABLE'],
  },
  'DELETE /api/interpretations/:id': {
    summary: 'Soft-delete an interpretation (its predictions leave open loops).',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/interpretations/:id/restore': {
    summary: 'Restore a soft-deleted interpretation.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/interpretations/:id/predictions': {
    summary: 'Add a prediction by hand.',
    ...write,
    params: ById,
    body: CreatePrediction,
    response: Prediction,
    status: 201,
  },
  'PATCH /api/predictions/:id': {
    summary: 'Edit a prediction, reschedule its check-in or withdraw it.',
    ...write,
    params: ById,
    body: PatchPrediction,
    response: Prediction,
  },
  'POST /api/readings/:id/followups': {
    summary: 'Record what happened; with prediction_id also sets that prediction status.',
    ...write,
    params: ById,
    body: CreateFollowUp,
    response: FollowUpResult,
    status: 201,
    errors: ['REFERENCE_INVALID'],
  },
  'PATCH /api/followups/:id': {
    summary: 'Edit a follow-up (its prediction status follows the outcome).',
    ...write,
    params: ById,
    body: PatchFollowUp,
    response: FollowUpResult,
  },
  'DELETE /api/followups/:id': {
    summary:
      'Soft-delete a follow-up; its prediction takes the outcome of its latest remaining follow-up, else `open`.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/followups/:id/restore': {
    summary: 'Restore a soft-deleted follow-up.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'GET /api/open-loops': {
    summary: 'Due and overdue check-ins of open predictions from accepted interpretations.',
    ...read,
    query: OpenLoopsQuery,
    response: OpenLoopPage,
  },
  // M9: scoped by uid (adds one VEVENT per live session)
  'GET /api/feeds/checkins.ics': {
    summary: 'Check-ins and sessions as an iCalendar feed (text/calendar) for calendar apps.',
    auth: 'feed_token',
    csrf: false,
    query: IcsFeedQuery,
    response: z.string(),
    responseType: 'text',
  },

  // Entities (M3, SPEC §5.9, §9). Every write is the person's own action (P10).
  'GET /api/entities': {
    summary: 'Entities by name, filtered by type, client flag or full text; cursor-paginated.',
    ...read,
    query: EntityListQuery,
    response: EntityPage,
  },
  'GET /api/entity-suggestions': {
    summary: '`@` autocomplete over names and aliases of live entities (id, type, name, aliases).',
    ...read,
    query: EntitySuggestQuery,
    response: z.array(EntitySuggestion),
  },
  // M9: scoped by uid (accepts `client`)
  'POST /api/entities': {
    summary: 'Create an entity; the pseudonym is auto-assigned unless given.',
    ...write,
    body: CreateEntity,
    response: EntityView,
    status: 201,
    errors: ['PSEUDONYM_TAKEN', 'CLIENT_REQUIRED', 'PROPERTY_NOT_ALLOWED', 'FIELD_KEY_REQUIRED'],
  },
  'GET /api/entities/:id': {
    summary:
      'Entity page: record, consent, stories, readings (paged), related entities, derived charts, what left the system.',
    ...read,
    params: ById,
    query: EntityDetailQuery,
    response: EntityDetail,
  },
  // M9: scoped by uid (accepts `client`)
  'PATCH /api/entities/:id': {
    summary: 'Edit an entity. Renaming does not rewrite text already written.',
    ...write,
    params: ById,
    body: PatchEntity,
    response: EntityView,
    errors: [
      'PSEUDONYM_TAKEN',
      'CLIENT_REQUIRED',
      'CLIENT_DATA_PRESENT',
      'PROPERTY_NOT_ALLOWED',
      'FIELD_KEY_REQUIRED',
    ],
  },
  'DELETE /api/entities/:id': {
    summary: 'Move to the trash (soft delete).',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/entities/:id/restore': {
    summary: 'Restore from the trash.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/entities/:id/purge': {
    summary:
      'Hard-delete a trashed entity: stories, links, consent, snapshots. Where it is querent or reader it is replaced (placeholder or anonymous); optionally its @mentions and name are scrubbed from your text, history included. Tombstone.',
    ...write,
    params: ById,
    body: EntityPurgeBody,
    response: EntityPurgeResult,
    errors: ['ENTITY_NOT_DELETED', 'PURGE_CONFIRMATION_MISMATCH'],
  },
  'POST /api/entities/:id/purge-preview': {
    summary: 'Dry run of the purge: the counts it would produce. Writes nothing.',
    ...write,
    params: ById,
    body: EntityPurgePreviewBody,
    response: EntityPurgePreview,
    errors: ['ENTITY_NOT_DELETED'],
  },
  'GET /api/entities/:id/export': {
    summary:
      'Everything about the entity as a zip (YAML, Markdown, its readings, their photos); recorded in the audit log.',
    ...read,
    params: ById,
    response: Binary,
    responseType: 'binary',
  },
  // ET.1 (ADR-0117): moving one entry to another instance or account. Owner's own file action; never an MCP tool.
  'GET /api/entities/:id/transfer/related': {
    summary:
      'The entries connected to this one (its link targets, and who is in the readings that would travel), so each can be brought along or replaced by a placeholder.',
    ...read,
    params: ById,
    response: TransferRelated,
  },
  'POST /api/entities/:id/transfer/export': {
    summary:
      'The entry, the readings it is in and their photos as a transfer zip (seshatlas/entity-transfer/v1). Related entries are brought along or become placeholders the person names. Recorded in the audit log.',
    ...write,
    params: ById,
    body: TransferExportRequest,
    response: Binary,
    responseType: 'binary',
    errors: ['REFERENCE_INVALID', 'PLACEHOLDER_NAME_TAKEN', 'TRANSFER_INVALID'],
  },
  // ET.2 (ADR-0117): the import half. The literal segment `entity-transfer` cannot clash with `/api/entities/:id`.
  'POST /api/entity-transfer/import': {
    summary:
      'Read a transfer zip (seshatlas/entity-transfer/v1) and plan what an import would do; with dry_run "false" and no blocking issue, write it in one transaction. The default is a dry run that writes nothing. Recorded in the audit log (counts only) when it writes.',
    ...write,
    body: TransferImportBody,
    bodyType: 'multipart',
    response: TransferImportReport,
    errors: [
      'TRANSFER_INVALID',
      'TRANSFER_BLOCKED',
      'IMPORT_BUSY',
      'PAYLOAD_TOO_LARGE',
      'QUOTA_EXCEEDED',
      'DISK_LOW',
    ],
  },
  'POST /api/entities/:id/stories': {
    summary: 'Add a dated story.',
    ...write,
    params: ById,
    body: CreateStory,
    response: EntityStoryView,
    status: 201,
  },
  'PATCH /api/stories/:id': {
    summary: 'Edit a story.',
    ...write,
    params: ById,
    body: PatchStory,
    response: EntityStoryView,
  },
  'DELETE /api/stories/:id': {
    summary: 'Soft-delete a story (hidden everywhere; removed for good when the entity is purged).',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'POST /api/stories/:id/restore': {
    summary: 'Restore a soft-deleted story.',
    ...write,
    params: ById,
    response: SoftDeleteState,
  },
  'PUT /api/entities/:id/links': {
    summary: 'Replace the outgoing links ("partner of", "owned by").',
    ...write,
    params: ById,
    body: PutEntityLinks,
    response: EntityView,
    errors: ['REFERENCE_INVALID'],
  },
  // M9: scoped by uid (cites a consent text version and a channel)
  'POST /api/entities/:id/consent': {
    summary: 'Record consent as the person stated it (adds a history row; becomes current).',
    ...write,
    params: ById,
    body: RecordConsent,
    response: EntityConsentState,
    status: 201,
    errors: ['CONSENT_TEXT_REQUIRED'],
  },
  'POST /api/entities/:id/charts/recompute': {
    summary:
      'Recompute the derived snapshots of the birth data (lunar, moon, ziwei, bazi, western-astrology) and their states.',
    ...write,
    params: ById,
    response: DerivedCharts,
  },
  'GET /api/entities/:id/charts': {
    summary:
      'ziwei, bazi and western-astrology charts of the entity as of a date (default: today in the owner zone): payload and Markdown per locale, or the typed reason one cannot be computed. ETag; sensitive.',
    ...read,
    params: ById,
    query: EntityChartsQuery,
    response: EntityCharts,
  },
  'GET /api/entities/:id/charts/timing': {
    summary:
      'One Western timing technique (return, progression, solar arc or profection) for a target year or date the person types (no default; a missing target is the typed state target_required). Computed on request and never stored, bundled, copied, exported or sent to an MCP client. Off until charts.western_timing.enabled (then answers like an unknown route). Sensitive; never cached.',
    ...read,
    params: ById,
    query: EntityTimingQuery,
    response: EntityTiming,
  },
  'POST /api/entities/:id/charts/copy': {
    summary:
      'One chart as Markdown for the clipboard. Same consent and chart gate as every chart egress; writes an ExportRecord (destination clipboard, chart_ref) and an AuditEvent in one transaction, never the text. The display route (GET) records nothing.',
    ...write,
    params: ById,
    body: EntityChartCopyBody,
    response: EntityChartCopy,
    status: 201,
    errors: ['CONSENT_REQUIRED'],
  },
  'POST /api/entities/:id/charts/export': {
    summary:
      "One chart as a static SVG or PNG file (ADR-0071, ADR-0074). Same consent, chart and place gates as every chart egress, in that order; a header that would reveal what the gates withhold is refused, never downgraded. Text is outlined by default (`text_mode`), so a file needs no fonts; a PNG is always drawn from the outlined SVG (`png_size`, `background`). Answers image/svg+xml or image/png as an attachment; writes an ExportRecord (destination file, chart_ref) and an AuditEvent in one transaction, never the picture. `preview: true` answers the same bytes and writes nothing. Not a JSON route: the client reads the body as a Blob. `chart` is a built-in kind or the kind of a diagram pack (`pack:<id>/<name>`, with the pack's own option words in `options.pack`); a pack that cannot draw it answers 422 `DIAGRAM_PACK_UNKNOWN` (`detail`: `not_installed`, `disabled`, `invalid` or `incompatible`) and never another picture.",
    ...write,
    params: ById,
    body: ChartExportBody,
    response: Binary,
    responseType: 'binary',
    errors: ['CONSENT_REQUIRED', 'DIAGRAM_PACK_UNKNOWN'],
  },

  'GET /api/chart-styles/preview': {
    summary:
      'A made-up sample chart of one family in an installed chart style (ADR-0075), as an SVG for an <img>. No entity and no birth data of the owner is read.',
    ...read,
    query: ChartStylePreviewQuery,
    response: Binary,
    responseType: 'binary',
  },

  // Statistics (M3, SPEC §5.14)
  'GET /api/stats': {
    summary: 'Every §5.14 metric for a filter, over accepted interpretations and live records.',
    ...read,
    query: StatsQuery,
    response: StatsResult,
  },

  // Context providers (M3, SPEC §12)
  'GET /api/readings/:id/context': {
    summary: 'Context snapshots of a reading (recomputed if a provider version or input changed).',
    ...read,
    params: ById,
    response: ReadingContext,
  },
  'POST /api/readings/:id/context/recompute': {
    summary: 'Recompute the context snapshots of a reading.',
    ...write,
    params: ById,
    response: ReadingContext,
  },
  'GET /api/context': {
    summary: 'Preview lunar and moon facts for an instant (wizard); nothing is stored.',
    ...read,
    query: ContextPreviewQuery,
    response: ContextPreview,
  },

  // Mirror
  'POST /api/mirror/export': {
    summary: 'Write the plain-file mirror under the data dir.',
    ...write,
    access: 'admin',
    response: MirrorExportResult,
    errors: ['ADMIN_ONLY'],
  },

  // Backups and nightly jobs (SPEC §14.2); the scheduler lives in the server process.
  'GET /api/backups': {
    summary:
      'Backup schedule, the last backup and mirror runs, and the archives in the backups folder.',
    ...read,
    access: 'admin',
    response: BackupStatus,
    errors: ['ADMIN_ONLY'],
  },
  'POST /api/backups/run': {
    summary: 'Write a backup now (and keep only the newest N).',
    ...write,
    access: 'admin',
    response: BackupRunResult,
    status: 201,
    errors: ['ADMIN_ONLY', 'JOB_RUNNING', 'BACKUP_FAILED'],
  },

  // Sessions: where you are logged in
  'GET /api/sessions': {
    summary:
      'Sessions of the user: device, coarse network, created and last seen; never token hashes.',
    ...read,
    response: SessionList,
  },
  'DELETE /api/sessions/:id': {
    summary: 'Log one other session out.',
    ...write,
    params: SessionParams,
    response: RevokedSession,
    errors: ['SESSION_CURRENT'],
  },
  'POST /api/sessions/revoke-others': {
    summary: 'Log out everywhere else; this session stays.',
    ...write,
    response: RevokedSessions,
  },

  // Lookups for the web
  'GET /api/entity-names': {
    summary: 'Names, types and aliases for up to 50 entity ids (chips); unknown ids are left out.',
    ...read,
    query: EntityNamesQuery,
    response: EntityNames,
  },
  'GET /api/birth/lunar-to-solar': {
    summary: 'Dry run: the 公历 day of a 农历 date (found: false for a day the calendar lacks).',
    ...read,
    access: 'shared',
    query: LunarToSolarQuery,
    response: LunarToSolar,
  },

  // The learners' section (M8.5, ADR-0094): typed values, nothing stored. POST so that Cache Storage never holds the body.
  'POST /api/learn/sky-window': {
    summary:
      'Ephemeris nodes for a time window (bodies, houses) or one exact instant, from typed values; nothing is stored.',
    ...write,
    body: SkyWindowRequest,
    response: SkyWindow,
  },
  'POST /api/learn/flow': {
    summary:
      'The 紫微 or 八字 layers (大限 to 流时) for up to 64 instants, or the unit lists of 紫微, from typed birth data; nothing is stored.',
    ...write,
    body: LearnFlowBody,
    response: LearnFlow,
  },
  ...mcpRoutes,
  ...rectifyRoutes,
  ...professionalRoutes,
  ...instanceRoutes,
  ...peopleRoutes,
  ...accountRoutes,
  ...meRoutes,
  ...diagramRoutes,
  ...glyphRoutes,
} as const satisfies Record<RouteKeyPattern, RouteSpec>;

export type Routes = typeof routes;
export type RouteKey = keyof Routes;
