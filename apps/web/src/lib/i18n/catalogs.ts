// Every UI catalog. `en` is the source and is complete by definition; `zh-CN` must be complete
// (TypeScript checks each area file). `zh-TW` is GENERATED from zh-CN (scripts/i18n-zh-tw.mjs) and loaded
// on demand (`loadZhTw`); it may lack keys, which then fall back to zh-CN (converted) and English.
// The other prepared locales are empty and fall back to English.
// Most areas ship with the app; the large ones of single screens (people and things, statistics)
// arrive with their routes (`loadArea`), so the first load stays small. Their keys are typed here.
import type enAccount from './en/account.js';
import type enAnnotations from './en/annotations.js';
import enBrowse from './en/browse.js';
import type enCharts from './en/charts.js';
import enCommon from './en/common.js';
import type enEntities from './en/entities.js';
import type enGuides from './en/guides.js';
import type enHelp from './en/help.js';
import type enLearn from './en/learn.js';
import enLlm from './en/llm.js';
import type enMcp from './en/mcp.js';
import type enMethods from './en/methods.js';
import enOps from './en/ops.js';
import type enPeople from './en/people.js';
import type enProfessional from './en/professional.js';
import type enProfessionalReport from './en/professional-report.js';
import type enProfessionalSession from './en/professional-session.js';
import type enProfessionalSettings from './en/professional-settings.js';
import enReading from './en/reading.js';
import type enRectify from './en/rectify.js';
import type enRectifyAdopt from './en/rectify-adopt.js';
import type enRectifyCandidates from './en/rectify-candidates.js';
import type enRectifyCompare from './en/rectify-compare.js';
import type enRectifyEvents from './en/rectify-events.js';
import type enRectifyQuestions from './en/rectify-questions.js';
import type enRectifyReview from './en/rectify-review.js';
import type enRectifyRun from './en/rectify-run.js';
import type enRectifySetup from './en/rectify-setup.js';
import type enRectifySoft from './en/rectify-soft.js';
import type enRectifyStart from './en/rectify-start.js';
import enSettings from './en/settings.js';
import enShell from './en/shell.js';
import type enStats from './en/stats.js';
import zhBrowse from './zh-CN/browse.js';
import zhCommon from './zh-CN/common.js';
import zhLlm from './zh-CN/llm.js';
import zhOps from './zh-CN/ops.js';
import zhReading from './zh-CN/reading.js';
import zhSettings from './zh-CN/settings.js';
import zhShell from './zh-CN/shell.js';

export const en = {
  ...enCommon,
  ...enShell,
  ...enReading,
  ...enBrowse,
  ...enSettings,
  ...enLlm,
  ...enOps,
};
export type MessageKey =
  | keyof typeof en
  | keyof typeof enEntities
  | keyof typeof enStats
  | keyof typeof enMcp
  | keyof typeof enMethods
  | keyof typeof enAnnotations
  | keyof typeof enCharts
  | keyof typeof enHelp
  | keyof typeof enGuides
  | keyof typeof enLearn
  | keyof typeof enRectify
  | keyof typeof enRectifyStart
  | keyof typeof enRectifySetup
  | keyof typeof enRectifyRun
  | keyof typeof enRectifyQuestions
  | keyof typeof enRectifyCandidates
  | keyof typeof enRectifyReview
  | keyof typeof enRectifyAdopt
  | keyof typeof enRectifyCompare
  | keyof typeof enRectifyEvents
  | keyof typeof enRectifySoft
  | keyof typeof enProfessional
  | keyof typeof enProfessionalSettings
  | keyof typeof enProfessionalReport
  | keyof typeof enProfessionalSession
  | keyof typeof enPeople
  | keyof typeof enAccount;

const zhCN: Record<keyof typeof en, string> = {
  ...zhCommon,
  ...zhShell,
  ...zhReading,
  ...zhBrowse,
  ...zhSettings,
  ...zhLlm,
  ...zhOps,
};

/** Areas loaded with their screens: both shipped locales at once (English is every fallback). */
export const LAZY_AREAS = {
  entities: () => Promise.all([import('./en/entities.js'), import('./zh-CN/entities.js')]),
  stats: () => Promise.all([import('./en/stats.js'), import('./zh-CN/stats.js')]),
  mcp: () => Promise.all([import('./en/mcp.js'), import('./zh-CN/mcp.js')]),
  methods: () => Promise.all([import('./en/methods.js'), import('./zh-CN/methods.js')]),
  annotations: () => Promise.all([import('./en/annotations.js'), import('./zh-CN/annotations.js')]),
  charts: () => Promise.all([import('./en/charts.js'), import('./zh-CN/charts.js')]),
  // Beginner mode's (i) texts (ADR-0078): fetched only while the mode is on.
  help: () => Promise.all([import('./en/help.js'), import('./zh-CN/help.js')]),
  // Guide packs in the web (ADR-0081): the Glossary page and the guide lines of the (i); fetched by a guide term or the glossary route.
  guides: () => Promise.all([import('./en/guides.js'), import('./zh-CN/guides.js')]),
  // The learners' section's controls kit (M8.5 L4, ADR-0092): fetched only where the section is used.
  learn: () => Promise.all([import('./en/learn.js'), import('./zh-CN/learn.js')]),
  // Reverse engineer (MRE, docs/handoffs/mre-contracts.md section 9): one area per screen group, fetched only with its route.
  rectify: () => Promise.all([import('./en/rectify.js'), import('./zh-CN/rectify.js')]),
  rectifyStart: () =>
    Promise.all([import('./en/rectify-start.js'), import('./zh-CN/rectify-start.js')]),
  rectifySetup: () =>
    Promise.all([import('./en/rectify-setup.js'), import('./zh-CN/rectify-setup.js')]),
  rectifyRun: () => Promise.all([import('./en/rectify-run.js'), import('./zh-CN/rectify-run.js')]),
  rectifyQuestions: () =>
    Promise.all([import('./en/rectify-questions.js'), import('./zh-CN/rectify-questions.js')]),
  rectifyCandidates: () =>
    Promise.all([import('./en/rectify-candidates.js'), import('./zh-CN/rectify-candidates.js')]),
  rectifyReview: () =>
    Promise.all([import('./en/rectify-review.js'), import('./zh-CN/rectify-review.js')]),
  rectifyAdopt: () =>
    Promise.all([import('./en/rectify-adopt.js'), import('./zh-CN/rectify-adopt.js')]),
  rectifySoft: () =>
    Promise.all([import('./en/rectify-soft.js'), import('./zh-CN/rectify-soft.js')]),
  // Added by C1 (MRE.7): the compare view's own area, loaded by the component (the contract's nine areas had no room for it).
  rectifyCompare: () =>
    Promise.all([import('./en/rectify-compare.js'), import('./zh-CN/rectify-compare.js')]),
  // Added by B1 (MRE.6): the Life events step, loaded by its route and by the Questions step (its link).
  rectifyEvents: () =>
    Promise.all([import('./en/rectify-events.js'), import('./zh-CN/rectify-events.js')]),
  // M9 Professional, Settings (W2): the section and the consent texts page; loaded by the Settings route and the consent texts route.
  professionalSettings: () =>
    Promise.all([
      import('./en/professional-settings.js'),
      import('./zh-CN/professional-settings.js'),
    ]),
  // M9 Professional, clients and consent (W1a): client fields, the consent flow and the clients list; loaded with the people screens and /clients.
  professional: () =>
    Promise.all([import('./en/professional.js'), import('./zh-CN/professional.js')]),
  // M9 Professional, reports and client lifecycle (W3): the report builder, the print view, the retention banner and the person page's audit and subject access cards.
  professionalReport: () =>
    Promise.all([import('./en/professional-report.js'), import('./zh-CN/professional-report.js')]),
  // M9 Professional, sessions in the reading screens (W1b): the session choice and fields, the session card and the Session badge; loaded by the reading routes and by the row that shows the badge.
  professionalSession: () =>
    Promise.all([
      import('./en/professional-session.js'),
      import('./zh-CN/professional-session.js'),
    ]),
  // MU.2 People (ADR-0116): the People screen, the invitation and reset-link screens and the reset notice; loaded by the screens that use them.
  people: () => Promise.all([import('./en/people.js'), import('./zh-CN/people.js')]),
  // MU.5b Settings > Account (ADR-0116): download my data and delete my account; loaded by the section.
  account: () => Promise.all([import('./en/account.js'), import('./zh-CN/account.js')]),
};
export type LazyArea = keyof typeof LAZY_AREAS;

/**
 * The generated zh-TW area files (everything in zh-TW/ except the hand-written overrides), as one lazy
 * group: whichever areas exist, so an area added later needs no edit here.
 */
const ZH_TW_FILES = import.meta.glob<Record<string, string>>(
  [
    './zh-TW/*.ts',
    '!./zh-TW/overrides.ts',
    '!./zh-TW/help.ts',
    '!./zh-TW/guides.ts',
    '!./zh-TW/learn.ts',
    '!./zh-TW/rectify.ts',
    '!./zh-TW/rectify-start.ts',
    '!./zh-TW/rectify-setup.ts',
    '!./zh-TW/rectify-run.ts',
    '!./zh-TW/rectify-questions.ts',
    '!./zh-TW/rectify-candidates.ts',
    '!./zh-TW/rectify-review.ts',
    '!./zh-TW/rectify-adopt.ts',
    '!./zh-TW/rectify-soft.ts',
    '!./zh-TW/rectify-compare.ts',
    '!./zh-TW/rectify-events.ts',
    '!./zh-TW/professional-settings.ts',
    '!./zh-TW/professional.ts',
    '!./zh-TW/professional-report.ts',
    '!./zh-TW/professional-session.ts',
    '!./zh-TW/people.ts',
    '!./zh-TW/account.ts',
  ],
  {
    import: 'default',
  },
);
/**
 * The generated zh-TW file of an area that must not load with the zh-TW locale, because its feature is off by default
 * (Beginner mode, ADR-0078). `loadArea` fetches it, for a Traditional reader only. Until then the zh-CN text is converted
 * on the spot, as for any key the generator has not written.
 */
export const LAZY_ZH_TW: Partial<
  Record<keyof typeof LAZY_AREAS, () => Promise<{ default: Record<string, string> }>>
> = {
  help: () => import('./zh-TW/help.js'),
  guides: () => import('./zh-TW/guides.js'),
  learn: () => import('./zh-TW/learn.js'),
  rectify: () => import('./zh-TW/rectify.js'),
  rectifyStart: () => import('./zh-TW/rectify-start.js'),
  rectifySetup: () => import('./zh-TW/rectify-setup.js'),
  rectifyRun: () => import('./zh-TW/rectify-run.js'),
  rectifyQuestions: () => import('./zh-TW/rectify-questions.js'),
  rectifyCandidates: () => import('./zh-TW/rectify-candidates.js'),
  rectifyReview: () => import('./zh-TW/rectify-review.js'),
  rectifyAdopt: () => import('./zh-TW/rectify-adopt.js'),
  rectifySoft: () => import('./zh-TW/rectify-soft.js'),
  rectifyCompare: () => import('./zh-TW/rectify-compare.js'),
  rectifyEvents: () => import('./zh-TW/rectify-events.js'),
  professionalSettings: () => import('./zh-TW/professional-settings.js'),
  professional: () => import('./zh-TW/professional.js'),
  professionalReport: () => import('./zh-TW/professional-report.js'),
  professionalSession: () => import('./zh-TW/professional-session.js'),
  people: () => import('./zh-TW/people.js'),
  account: () => import('./zh-TW/account.js'),
};
export const loadZhTw = () => Promise.all(Object.values(ZH_TW_FILES).map((load) => load()));

/** UI locales with a catalog. `en`, `zh-CN` and `zh-TW` are selectable (core `UiLocale`). */
export const CATALOG_LOCALES = ['en', 'zh-CN', 'zh-TW', 'ms', 'ja'] as const;
export type CatalogLocale = (typeof CATALOG_LOCALES)[number];

export const catalogs: Record<CatalogLocale, Partial<Record<MessageKey, string>>> = {
  en: { ...en },
  'zh-CN': { ...zhCN },
  // Filled by `loadLocale('zh-TW')`.
  'zh-TW': {},
  // Prepared (SPEC §14.5): empty until translated; every key falls back to English.
  ms: {},
  ja: {},
};
