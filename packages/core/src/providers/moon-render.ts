// Moon rendering (zh-CN and en): one body line, then the footer (added by the provider).
import type { MoonOctant, MoonPayload, ZodiacSign } from './moon.js';
import { forLocale, isChinese } from './types.js';
import { displayMinute } from './wall.js';

const OCTANT_ZH: Readonly<Record<MoonOctant, string>> = {
  new: '新月',
  waxing_crescent: '娥眉月',
  first_quarter: '上弦月',
  waxing_gibbous: '盈凸月',
  full: '满月',
  waning_gibbous: '亏凸月',
  last_quarter: '下弦月',
  waning_crescent: '残月',
};

export const SIGN_ZH: Readonly<Record<ZodiacSign, string>> = {
  aries: '白羊座',
  taurus: '金牛座',
  gemini: '双子座',
  cancer: '巨蟹座',
  leo: '狮子座',
  virgo: '处女座',
  libra: '天秤座',
  scorpio: '天蝎座',
  sagittarius: '射手座',
  capricorn: '摩羯座',
  aquarius: '水瓶座',
  pisces: '双鱼座',
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function renderMoonBody(p: MoonPayload, locale: string): string {
  const pct = Math.round(p.illumination * 100);
  const angle = p.phase_angle.toFixed(1);
  const t = (ts: string) => displayMinute(ts);
  if (isChinese(locale))
    return forLocale(
      locale,
      [
        `月相：${OCTANT_ZH[p.phase]}，照亮 ${pct}%（相位角 ${angle}°），月亮位于${SIGN_ZH[p.moon_sign]}（回归黄道）`,
        `新月：上次 ${t(p.previous_new)}，下次 ${t(p.next_new)}`,
        `满月：上次 ${t(p.previous_full)}，下次 ${t(p.next_full)}`,
      ].join(' · '),
    );
  return [
    `Moon: ${p.phase.replace('_', ' ')}, ${pct}% illuminated (phase angle ${angle}°), in ${capital(p.moon_sign)} (tropical)`,
    `new moon: previous ${t(p.previous_new)}, next ${t(p.next_new)}`,
    `full moon: previous ${t(p.previous_full)}, next ${t(p.next_full)}`,
  ].join(' · ');
}
