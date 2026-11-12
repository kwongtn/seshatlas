# Attribution: rectification pack

Pack `rectification-default`, version 1.0.0, licence `CC0-1.0`. Data only: the adapter code is in `@seshatlas/core` (`rectify/pack/`, `rectify/soft/`).
Since 2026-11-12 (owner decision) this is the only built-in rectification pack: it carries the hard questions, the event questions and the technique tables.

- The seventeen hard questions and the ten event questions in `questions.yaml`, and the school names in `schools.yaml`: original wording written for Seshatlas, in English and Simplified Chinese.
  No third-party text. The Traditional Chinese (`zh-TW`) lines were converted from the Simplified ones once with OpenCC `s2twp` (the converter of `corepack pnpm i18n:zh-tw`).
  They are machine converted and nobody has reviewed them (`docs/WORDING-REVIEW.md`).
- The convention names in `schools.yaml` (late 子 hour, true solar time, year changes at 立春 or at lunar new year) describe common practice as the pack author
  understands it. They are not checked against a printed edition.
- The `margins:` numbers are the pack author's starting values, not measurements.
- `techniques.yaml` is a table of rules, each naming a source by title: Ptolemy, Tetrabiblos; Robert Hand, Planets in Transit (1976); Alan Leo, The Progressed Horoscope (1905); Noel Tyl, Prediction in Astrology (1991) and Solar Arcs (2001);
  《紫微斗数全书》; 王亭之《谈星》; 沈孝瞻《子平真诠》; 《渊海子平》. **Every one of these was named from memory and has not been checked against the text**, including which topic a rule belongs to; the lists of planets, angles, palaces and 十神 per event
  are the pack author's reading. No passage of any text is reproduced. The orbs are starting values, not measurements. The owner approves the rows before a release offers them (`docs/handoffs/mre-contracts.md` section 12.4).
  These tables are now part of the default pack, so they are on the default path; they are still off until a case ticks "soft techniques" and picks techniques.
- The research this feature rests on found timing techniques no better than chance (`docs/ideas/mre-reverse-engineer.md` section 3.5). The event answers and the rules only re-rank candidate windows; the screens say so.
