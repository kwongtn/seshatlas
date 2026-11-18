// Consent texts (M9, docs/handoffs/m9-contracts.md section 3, D5): the library of versions a consent record cites. A
// text is the practitioner's policy, not personal data: stored plain, never edited, never deleted (a retired text stays
// so the history resolves). The same body as the newest version is not a new version.
import { AppError, newId } from '@seshatlas/core';
import { desc, eq } from 'drizzle-orm';
import { sha256Hex } from '../auth/crypto.js';
import { consentTexts } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { serverNow } from '../time.js';

type TextRow = typeof consentTexts.$inferSelect;

const view = (r: TextRow) => ({
  id: r.id,
  version: r.version,
  title: r.title,
  body: r.body,
  text_hash: r.text_hash,
  created_at: r.created_at,
});

export const consentTextHandlers = {
  // M9: scoped by uid
  'GET /api/consent-texts': (_a, req) => ({
    items: req.app.db
      .select()
      .from(consentTexts)
      .where(eq(consentTexts.user_id, uid(req)))
      .orderBy(desc(consentTexts.version))
      .all()
      .map(view),
  }),
  // M9: scoped by uid
  'POST /api/consent-texts': ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const text_hash = sha256Hex(body.body);
    const row = app.db.transaction((tx): TextRow => {
      const newest = tx
        .select()
        .from(consentTexts)
        .where(eq(consentTexts.user_id, userId))
        .orderBy(desc(consentTexts.version))
        .limit(1)
        .get();
      if (newest?.text_hash === text_hash) throw new AppError('CONSENT_TEXT_UNCHANGED');
      const next = {
        id: newId(),
        user_id: userId,
        version: (newest?.version ?? 0) + 1,
        title: body.title,
        body: body.body,
        text_hash,
        created_at: serverNow(app),
      };
      // scope: next is built above with user_id: userId
      tx.insert(consentTexts).values(next).run();
      return next;
    });
    audit(app, {
      userId,
      actor: 'user',
      action: 'consent_text.create',
      target_type: 'consent_text',
      target_id: row.id,
      details: { version: row.version },
    });
    return view(row);
  },
} satisfies Partial<Handlers>;
