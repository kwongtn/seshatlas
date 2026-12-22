// Prompt and method pack semantics (SPEC §6.6, §6.7).

import { chartDiagramProblems } from '../chartviz/diagram-pack/load.js';
import { chartStyleProblems } from '../chartviz/style.js';
import { ichingDataProblems } from '../methods/iching-data.js';
import type { ChartDataIssues } from '../providers/chart-data.js';
import { baziDataIssues } from '../providers/chart-data-bazi.js';
import { fengShuiDataIssues } from '../providers/chart-data-feng-shui.js';
import { gematriaDataIssues } from '../providers/chart-data-gematria.js';
import { hebrewDataIssues } from '../providers/chart-data-hebrew.js';
import { humanDesignDataIssues } from '../providers/chart-data-human-design.js';
import { kpDataIssues } from '../providers/chart-data-kp.js';
import { mesoamericanDataIssues } from '../providers/chart-data-mesoamerican.js';
import { numerologyDataIssues } from '../providers/chart-data-numerology.js';
import { vedicDataIssues } from '../providers/chart-data-vedic.js';
import { ziweiDataIssues } from '../providers/chart-data-ziwei.js';
import { westernDataProblems } from '../providers/western-data.js';
import { rectifyDataIssues } from '../rectify/pack/parse.js';
import { rulesProblems } from '../rules/index.js';
import { BUILTIN_ADAPTERS } from './context.js';
import { packFileKind } from './files.js';
import {
  type Doc,
  duplicates,
  has,
  missingHint,
  type Run,
  readJson,
  readYaml,
  report,
  reportAt,
  resolveRef,
} from './run.js';
import type { LoadedMethod, LoadedPrompts, MethodManifest, PromptsManifest } from './types.js';

/** The chart-data adapters whose `data:` files are read by a parser of the providers. */
const CHART_DATA_ISSUES: Readonly<
  Record<string, (files: Readonly<Record<string, unknown>>) => ChartDataIssues>
> = {
  ziwei: ziweiDataIssues,
  bazi: baziDataIssues,
  mesoamerican: mesoamericanDataIssues,
  hebrew: hebrewDataIssues,
  'human-design': humanDesignDataIssues,
  vedic: vedicDataIssues,
  'feng-shui': fengShuiDataIssues,
  numerology: numerologyDataIssues,
  gematria: gematriaDataIssues,
  kp: kpDataIssues,
};

export function checkPrompts(run: Run, doc: Doc<PromptsManifest>, base: string): LoadedPrompts {
  const { blocks, templates = [] } = doc.value;
  blocks.forEach((b, i) => {
    const prefix = b.id.split('.', 1)[0];
    if (prefix !== b.category) {
      reportAt(
        run,
        doc,
        `/blocks/${i}/id`,
        'PROMPT_BLOCK_PREFIX',
        `Block \`${b.id}\` has \`category: ${b.category}\` but its id starts with \`${prefix}.\`.`,
        `Rename it to \`${b.category}.${b.id.slice((prefix ?? '').length + 1)}\` or change the category.`,
      );
    }
  });
  for (const [id, idx] of duplicates(blocks, (b) => b.id)) {
    for (const i of idx.slice(1))
      reportAt(
        run,
        doc,
        `/blocks/${i}/id`,
        'PROMPT_BLOCK_DUPLICATE',
        `Block id \`${id}\` is defined ${idx.length} times.`,
      );
  }
  for (const [id, idx] of duplicates(templates, (t) => t.id)) {
    for (const i of idx.slice(1))
      reportAt(
        run,
        doc,
        `/templates/${i}/id`,
        'PROMPT_TEMPLATE_DUPLICATE',
        `Template id \`${id}\` is defined ${idx.length} times.`,
        'Bump `version` on one template instead of reusing the id.',
      );
  }
  const ids = new Set(blocks.map((b) => b.id));
  templates.forEach((t, i) => {
    t.blocks.forEach((id, j) => {
      if (!ids.has(id))
        reportAt(
          run,
          doc,
          `/templates/${i}/blocks/${j}`,
          'PROMPT_TEMPLATE_UNKNOWN_BLOCK',
          `Template \`${t.id}\` uses block \`${id}\`, which this pack does not define.`,
          'It renders only if another installed prompt pack defines it.',
        );
    });
  });
  return { kind: 'prompts', path: doc.path, base, manifest: doc.value };
}

export function checkMethod(run: Run, doc: Doc<MethodManifest>, base: string): LoadedMethod {
  const method = doc.value;
  const adapters = run.ctx.adapters ?? BUILTIN_ADAPTERS;
  if (!adapters.includes(method.adapter)) {
    reportAt(
      run,
      doc,
      '/adapter',
      'METHOD_ADAPTER_UNKNOWN',
      `No method adapter \`${method.adapter}\` is registered; new adapters need code (SPEC §6.6).`,
      `Registered adapters: ${adapters.map((a) => `\`${a}\``).join(', ')}.`,
    );
  }
  const loaded: LoadedMethod = { kind: 'method', path: doc.path, base, manifest: method, data: {} };
  const file = (ref: string, pointer: string) => {
    const path = resolveRef(base, ref);
    if (has(run, path)) return path;
    reportAt(
      run,
      doc,
      pointer,
      'FILE_MISSING',
      `\`${ref}\` does not exist in the pack.`,
      missingHint(run, path),
    );
    return undefined;
  };
  if (method.cast_schema !== undefined) {
    const path = file(method.cast_schema, '/cast_schema');
    if (path) {
      const schema = readJson(run, path);
      if (schema !== undefined) loaded.cast_schema = schema;
    }
  }
  const data: [string, unknown][] = [];
  method.data?.forEach((ref, i) => {
    const path = file(ref, `/data/${i}`);
    if (!path) return;
    const kind = packFileKind(path);
    const value =
      kind === 'yaml'
        ? readYaml(run, path)?.value
        : kind === 'json'
          ? readJson(run, path)
          : undefined;
    if (kind !== 'yaml' && kind !== 'json')
      reportAt(
        run,
        doc,
        `/data/${i}`,
        'FILE_TYPE_NOT_ALLOWED',
        `Method data \`${ref}\` must be YAML or JSON.`,
      );
    else if (value !== undefined) data.push([ref, value]);
  });
  loaded.data = Object.fromEntries(data);
  // A table the adapter would read leniently (and so silently relabel casts) is refused here (ADR-0042).
  if (method.adapter === 'iching')
    for (const p of ichingDataProblems(loaded.data))
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file) ?? p.file });
  if (method.adapter === 'western-astrology')
    for (const p of westernDataProblems(loaded.data))
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file) ?? p.file });
  // chart-style packs (ADR-0075): palette, glyphs, layout and labels, nothing else; every fault is refused with its own finding.
  if (method.adapter === 'chart-style') {
    if (method.input_kind !== 'chart')
      reportAt(run, doc, '/input_kind', 'SCHEMA', 'A chart-style pack has `input_kind: chart`.');
    for (const p of chartStyleProblems(loaded.data))
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file) ?? p.file });
  }
  // chart-diagram packs (ADR-0134): a template over the closed scene model, art as path data and credits; refused, never ignored.
  if (method.adapter === 'chart-diagram') {
    if (method.input_kind !== 'chart')
      reportAt(run, doc, '/input_kind', 'SCHEMA', 'A chart-diagram pack has `input_kind: chart`.');
    for (const p of chartDiagramProblems(loaded.data, { packId: method.id }))
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file) ?? p.file });
  }
  // rectification packs (ADR-0105): questions, techniques and schools are checked in code; a pack cannot ship code. Warnings
  // (wording missing in a language, a soft question without its rule) travel in `QuestionPack.warnings` and are not pack issues.
  if (method.adapter === 'rectification') {
    if (method.input_kind !== 'questionnaire')
      reportAt(
        run,
        doc,
        '/input_kind',
        'SCHEMA',
        'A rectification pack has `input_kind: questionnaire`.',
      );
    for (const p of rectifyDataIssues(loaded.data).problems)
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file) ?? p.file });
  }
  // rule packs (SPEC §6.6): the person's own rules; refused, never ignored. A pack that could flag nothing is a fault too.
  if (method.adapter === 'rules') {
    if (method.input_kind !== 'none')
      reportAt(run, doc, '/input_kind', 'SCHEMA', 'A rules pack has `input_kind: none`.');
    for (const p of rulesProblems(loaded.data))
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file ?? '') });
    const files = Object.entries(
      loaded.data as Record<string, { method?: unknown; rules?: unknown }>,
    );
    const own = files.filter(([, d]) => d?.method === 'rules' || d?.rules !== undefined);
    // A listed file that is missing or unreadable already has its own finding.
    if (own.length === 0 && data.length === (method.data?.length ?? 0))
      reportAt(run, doc, '/data', 'SCHEMA', 'A rules pack needs a data file with `method: rules`.');
    for (const [ref, d] of own)
      if (Array.isArray(d.rules) && d.rules.length === 0)
        report(run, 'SCHEMA', 'A rules file needs at least one rule.', {
          file: resolveRef(base, ref),
        });
  }
  // ziwei / bazi / mesoamerican / hebrew / human-design / vedic / feng-shui / numerology / gematria / kp chart-data packs (ADR-0052, MM.3a, MM.3b, MM.6, MM.5a, MM.7, MM.3c, MM.5c): invalid tables are refused; star names the lists do not know are only warned about.
  const chartIssues = Object.hasOwn(CHART_DATA_ISSUES, method.adapter)
    ? CHART_DATA_ISSUES[method.adapter]
    : undefined;
  if (chartIssues) {
    const { problems, warnings } = chartIssues(loaded.data);
    for (const p of problems)
      report(run, 'SCHEMA', p.message, { file: resolveRef(base, p.file) ?? p.file });
    for (const w of warnings)
      report(run, 'METHOD_DATA_UNKNOWN_STAR', w.message, {
        file: resolveRef(base, w.file) ?? w.file,
      });
  }
  if (method.bundle_template !== undefined) {
    const path = file(method.bundle_template, '/bundle_template');
    if (path) {
      run.used.add(path);
      const text = run.text.get(path);
      if (text !== undefined) loaded.bundle_template = text;
    }
  }
  return loaded;
}
