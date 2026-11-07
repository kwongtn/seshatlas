// The word lists of the P2 lint (SPEC §6.10): second person, predictive modals and value words, per language.
// Plain data on purpose: change a list here (or add a language) without touching the validator or a schema.
// The lint is a heuristic that catches a slip, not an intention (a false hit is rephrased, never silenced).
// Keys are the primary language subtag of a guide file's locale (`zh-TW` -> `zh`); a language with no entry is not linted.

export type P2Category = 'second-person' | 'predictive' | 'value';

export interface P2Rule {
  category: P2Category;
  /** Matched whole-word for languages with spaces (`boundary`), else as a substring. Longer words win. */
  words: readonly string[];
  /** Neutral compounds that contain a word above (`社会` holds `会`); they are blanked out before matching. */
  except?: readonly string[];
}

export interface P2Language {
  /** True when words are separated by spaces and must match whole. */
  boundary: boolean;
  rules: readonly P2Rule[];
}

export const P2_LANGUAGES: Readonly<Record<string, P2Language>> = {
  en: {
    boundary: true,
    rules: [
      { category: 'second-person', words: ['you', 'your', 'yours', 'yourself', 'yourselves'] },
      {
        category: 'predictive',
        words: ['will', "won't", 'shall', 'should', "shouldn't", 'going to', 'ought to'],
      },
      {
        category: 'value',
        words: [
          'lucky',
          'unlucky',
          'luckily',
          'good luck',
          'bad luck',
          'favourable',
          'favorable',
          'unfavourable',
          'unfavorable',
          'auspicious',
          'inauspicious',
          'fortunate',
          'unfortunate',
          'fortunately',
          'unfortunately',
          'ominous',
        ],
      },
    ],
  },
  // Simplified and Traditional share one list: a zh-TW file is hand-written Traditional, a zh-CN file Simplified.
  zh: {
    boundary: false,
    rules: [
      { category: 'second-person', words: ['你', '您'] },
      {
        category: 'predictive',
        words: [
          '将会',
          '將會',
          '将要',
          '將要',
          '必将',
          '必將',
          '一定会',
          '一定會',
          '应该',
          '應該',
          '应当',
          '應當',
          '会',
          '會',
        ],
        // `会` is also in many neutral words, among them the astrology terms 会照 and 会合.
        except: [
          '会照',
          '会合',
          '会议',
          '会场',
          '会员',
          '会长',
          '会所',
          '会计',
          '会面',
          '会见',
          '会同',
          '社会',
          '机会',
          '大会',
          '协会',
          '聚会',
          '学会',
          '宴会',
          '集会',
          '教会',
          '都会',
          '晚会',
          '约会',
          '开会',
          '误会',
          '理会',
          '体会',
          '领会',
          '附会',
          '照会',
          '工会',
          '商会',
          '国会',
          '议会',
          '例会',
          '會照',
          '會合',
          '會議',
          '會場',
          '會員',
          '會長',
          '會所',
          '會計',
          '會面',
          '會見',
          '會同',
          '社會',
          '機會',
          '大會',
          '協會',
          '聚會',
          '學會',
          '宴會',
          '集會',
          '教會',
          '都會',
          '晚會',
          '約會',
          '開會',
          '誤會',
          '理會',
          '體會',
          '領會',
          '附會',
          '照會',
          '工會',
          '商會',
          '國會',
          '議會',
          '例會',
        ],
      },
      {
        category: 'value',
        words: [
          '吉',
          '凶',
          '兇',
          '好运',
          '好運',
          '厄运',
          '厄運',
          '幸运',
          '幸運',
          '不幸',
          '倒霉',
          '倒楣',
        ],
        except: [
          '吉林',
          '吉他',
          '吉普',
          '吉隆坡',
          '吉尼斯',
          '凶手',
          '兇手',
          '元凶',
          '元兇',
          '行凶',
          '行兇',
        ],
      },
    ],
  },
};
