// How a unit of a scrubber reads aloud (`aria-valuetext`) and in the row of a list: names, numbers and 干支 only (P2). The words are the
// `learn` catalog's templates; nothing here says what a layer means.
import type { DailyUnit, DecadalUnit, HourlyUnit, MonthlyUnit, YearlyUnit } from '@seshatlas/core';
import type { MessageKey, Params } from '../../i18n/index.svelte.js';
import type { AnyUnit, Level } from './axes.js';

type T = (key: MessageKey, params?: Params) => string;
const gz = (u: { stem_key: string; branch_key: string }) => `${u.stem_key}${u.branch_key}`;

export function unitText(t: T, level: Level, u: AnyUnit): string {
  switch (level) {
    case 'decadal': {
      const d = u as DecadalUnit;
      return d.kind === 'childhood'
        ? t('learn.zw.unit.childhood', { age: d.age_range[0], ganzhi: gz(d) })
        : t('learn.zw.unit.decadal', { from: d.age_range[0], to: d.age_range[1], ganzhi: gz(d) });
    }
    case 'yearly': {
      const y = u as YearlyUnit;
      return t('learn.zw.unit.yearly', { year: String(y.year), age: y.age, ganzhi: gz(y) });
    }
    case 'monthly': {
      const m = u as MonthlyUnit;
      const part =
        m.part === 'normal'
          ? ''
          : t(m.part === 'first' ? 'learn.zw.unit.first' : 'learn.zw.unit.second', {
              from: m.day_range[0],
              to: m.day_range[1],
            });
      return t(m.is_leap ? 'learn.zw.unit.monthlyLeap' : 'learn.zw.unit.monthly', {
        month: m.month,
        ganzhi: gz(m),
        part,
      });
    }
    case 'daily': {
      const d = u as DailyUnit;
      return t('learn.zw.unit.daily', { day: d.day, date: d.solar_date, ganzhi: gz(d) });
    }
    case 'hourly': {
      const h = u as HourlyUnit;
      return t(h.late_zi ? 'learn.zw.unit.hourlyLate' : 'learn.zw.unit.hourly', {
        branch: h.branch,
        ganzhi: gz(h),
      });
    }
  }
}
