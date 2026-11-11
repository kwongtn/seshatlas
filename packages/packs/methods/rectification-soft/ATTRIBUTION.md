# Attribution: rectification soft pack

Pack `rectification-soft`, version 1.0.0, licence `CC0-1.0`. Data only: the adapter code is in `@seshatlas/core` (`rectify/pack/`, `rectify/soft/`).

- The seventeen hard questions in `questions.yaml` and the school presets in `schools.yaml` are copies of those in `rectification-default` (original wording, CC0); a test keeps the copies identical.
- The ten event questions in `questions.yaml` are original wording written for Seshatlas, in English and Simplified Chinese. The Traditional Chinese (`zh-TW`) lines were converted from the Simplified ones once with OpenCC
  `s2twp`; they are machine converted and nobody has reviewed them (`docs/WORDING-REVIEW.md`).
- `techniques.yaml` is a table of rules, each naming a source by title: Ptolemy, Tetrabiblos; Robert Hand, Planets in Transit (1976); Alan Leo, The Progressed Horoscope (1905); Noel Tyl, Prediction in Astrology (1991) and Solar Arcs (2001);
  《紫微斗数全书》; 王亭之《谈星》; 沈孝瞻《子平真诠》; 《渊海子平》. **Every one of these was named from memory and has not been checked against the text**, including which topic a rule belongs to; the lists of planets, angles, palaces and 十神 per event
  are the pack author's reading. No passage of any text is reproduced. The orbs are starting values, not measurements. The owner approves the rows before a release offers them (`docs/handoffs/mre-contracts.md` section 12.4).
- The research this feature rests on found timing techniques no better than chance (`docs/ideas/mre-reverse-engineer.md` section 3.5). The rules only re-rank candidate windows; the screens say so.
