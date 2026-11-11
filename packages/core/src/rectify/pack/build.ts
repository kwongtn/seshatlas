import type { I18nObject } from '../../domain/common.js';
import { QuestionPack } from '../types.js';
import { parseRectifyData, rectifyPackHash } from './parse.js';

/**
 * The pack as the engine takes it: parsed, validated, fingerprinted. Null when the data has any problem (the loader refuses such a
 * pack at install, so this is a guard). `meta` is the manifest's `name` and `source`; without a name the pack id stands in for it.
 */
export function buildQuestionPack(
  ref: string,
  files: Readonly<Record<string, unknown>>,
  meta: { name?: I18nObject; source?: string } = {},
): QuestionPack | null {
  const { data, warnings } = parseRectifyData(files);
  if (!data) return null;
  const r = QuestionPack.safeParse({
    ref,
    hash: rectifyPackHash(files),
    name: meta.name ?? { en: ref.split('@')[0] ?? ref },
    ...(meta.source !== undefined && { source: meta.source }),
    questions: data.questions,
    techniques: data.techniques,
    schools: data.schools,
    default_school: data.default_school,
    margins: data.margins,
    warnings: warnings.slice(0, 40).map((w) => `${w.file}: ${w.message}`.slice(0, 300)),
  });
  return r.success ? r.data : null;
}
