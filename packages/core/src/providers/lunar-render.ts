// Lunar rendering (zh-CN and en). Chinese terms stay as written (SPEC §0); English adds glosses.
// One body line (the bundle joins one-line context texts with ` · `), then the footer.
import type { LunarPayload, SolarTermAt } from './lunar.js';
import { forLocale, isChinese } from './types.js';
import { displayMinute } from './wall.js';

const TERM_EN: Readonly<Record<string, string>> = {
  小寒: 'Minor Cold',
  大寒: 'Major Cold',
  立春: 'Start of Spring',
  雨水: 'Rain Water',
  惊蛰: 'Awakening of Insects',
  春分: 'Spring Equinox',
  清明: 'Pure Brightness',
  谷雨: 'Grain Rain',
  立夏: 'Start of Summer',
  小满: 'Grain Buds',
  芒种: 'Grain in Ear',
  夏至: 'Summer Solstice',
  小暑: 'Minor Heat',
  大暑: 'Major Heat',
  立秋: 'Start of Autumn',
  处暑: 'End of Heat',
  白露: 'White Dew',
  秋分: 'Autumn Equinox',
  寒露: 'Cold Dew',
  霜降: "Frost's Descent",
  立冬: 'Start of Winter',
  小雪: 'Minor Snow',
  大雪: 'Major Snow',
  冬至: 'Winter Solstice',
};

/** The English gloss of a 节气 name written Simplified (undefined for a word that is not one), for pages that print it beside the characters. */
export const solarTermEn = (name: string): string | undefined => TERM_EN[name];

const ZODIAC_EN: Readonly<Record<string, string>> = {
  鼠: 'Rat',
  牛: 'Ox',
  虎: 'Tiger',
  兔: 'Rabbit',
  龙: 'Dragon',
  蛇: 'Snake',
  马: 'Horse',
  羊: 'Goat',
  猴: 'Monkey',
  鸡: 'Rooster',
  狗: 'Dog',
  猪: 'Pig',
};

const termEn = (t: SolarTermAt) =>
  `${t.name} (${TERM_EN[t.name] ?? t.name}) ${displayMinute(t.at)}`;

export function renderLunarBody(p: LunarPayload, locale: string): string {
  const { date: d, ganzhi: g, solar_term: st } = p;
  if (isChinese(locale)) {
    const late = p.options.late_zi_next_day ? '（晚子时按次日）' : '';
    const zh = [
      `农历${g.year}年${d.month_name}${d.day_name}`,
      `干支：${g.year}年 ${g.month}月 ${g.day}日 ${g.hour}时${late}`,
      `生肖${p.zodiac}`,
      `${p.shichen.branch}时（${p.shichen.index}）`,
      `节气：${st.current.name}（${displayMinute(st.current.at)} 起），下一个${st.next.name}（${displayMinute(st.next.at)}）`,
    ].join(' · ');
    return forLocale(locale, zh);
  }
  const month = `${d.leap_month ? 'leap month' : 'month'} ${d.month} (${d.month_name})`;
  const late = p.options.late_zi_next_day ? ' (late 子 hour counts as the next day)' : '';
  return [
    `Chinese calendar: ${g.year} year (${ZODIAC_EN[p.zodiac] ?? p.zodiac}), ${month}, day ${d.day} (${d.day_name})`,
    `Ganzhi: year ${g.year}, month ${g.month}, day ${g.day}, hour ${g.hour}${late}`,
    `Shichen ${p.shichen.branch} (${p.shichen.index})`,
    `Solar term ${termEn(st.current)} (started), next ${termEn(st.next)}`,
  ].join(' · ');
}
