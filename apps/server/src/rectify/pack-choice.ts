// The pack a new Reverse engineer case records (brief E6, contracts 6.3). D1 imports this one function; the choice itself is `activePackRow`.
import type { CasePacks } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { refOf } from '../packs/registry.js';
import { activePackRow, loadQuestionPack } from './pack.js';

/** The active rectification pack as a case records it (`ref` and content hash); null while no usable pack is installed. */
export /*@m11*/async function activePackRef(app: AppContext, userId: string): Promise<CasePacks['rectification']> {
  const row = await activePackRow(app, userId);
  const pack = row ? loadQuestionPack(app, refOf(row)) : null;
  return pack ? { ref: pack.ref, hash: pack.hash } : null;
}
