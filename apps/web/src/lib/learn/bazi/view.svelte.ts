// What the picture and the table of the 八字 stack share, made once per page: the words in the chart language (ADR-0058), the picture words the
// scenes are built with, and the facts of the item shown. Call it while a component initialises (the words read the chart language from the
// context).
import { baziWords } from '../../charts/bazi-words.js';
import { t } from '../../i18n/index.svelte.js';
import { type StackFacts, stackFacts } from './facts.js';
import type { BaziLab } from './lab.svelte.js';
import type { PictureWords } from './picture.js';

export function stackView(lab: BaziLab) {
  const w = baziWords();
  const words = $derived<PictureWords>({
    strings: w.strings(),
    language: w.gloss(),
    zh: w.zh,
    names: {
      xiaoyun: t('learn.bz.col.xiaoyun'),
      liunian: t('learn.bz.col.liunian'),
      liuyue: t('learn.bz.col.liuyue'),
      liuri: t('learn.bz.col.liuri'),
      liushi: t('learn.bz.col.liushi'),
    },
    natal: { title: t('learn.bz.fig.natalTitle'), desc: t('learn.bz.fig.natalDesc') },
    flow: { title: t('learn.bz.fig.flowTitle'), desc: t('learn.bz.fig.flowDesc') },
  });
  const facts = $derived.by((): StackFacts | null => {
    const head = lab.head;
    const item = lab.shown;
    return head && item ? stackFacts(head, item, lab.layerId, w) : null;
  });
  return {
    w,
    get words() {
      return words;
    },
    get facts() {
      return facts;
    },
  };
}
export type StackView = ReturnType<typeof stackView>;
