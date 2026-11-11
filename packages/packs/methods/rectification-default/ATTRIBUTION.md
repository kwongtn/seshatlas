# Attribution: rectification question pack

Pack `rectification-default`, version 1.0.0, licence `CC0-1.0`. Data only: the adapter code is in `@seshatlas/core` (`rectify/pack/`).

- `questions.yaml` and the school names in `schools.yaml`: original wording written for Seshatlas, in English and Simplified Chinese. No third-party text.
  The Traditional Chinese (`zh-TW`) lines were converted from the Simplified ones once with OpenCC `s2twp` (the converter of `corepack pnpm i18n:zh-tw`).
  They are machine converted and nobody has reviewed them (`docs/WORDING-REVIEW.md`).
- The convention names in `schools.yaml` (late 子 hour, true solar time, year changes at 立春 or at lunar new year) describe common practice as the pack author
  understands it. They are not checked against a printed edition.
- The `margins:` numbers are the pack author's starting values, not measurements.
- There is no technique or significator table in this pack, so there is no rule here that needs a source.
