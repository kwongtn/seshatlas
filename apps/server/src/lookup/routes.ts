// Two small read-only lookups the web asked for (docs/handoffs/web-m3-status.md): names for many
// entity ids in one request, and a dry-run 农历 to 公历 conversion. Neither writes anything.
import { and, eq, inArray } from 'drizzle-orm';
import { entities } from '../db/schema.js';
import { storedBirth } from '../entities/birth.js';
import { aliasesOf } from '../entities/store.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';

export const lookupHandlers = {
  'GET /api/entity-names': async ({ query }, req) => {
    const ids = [...new Set(query.ids)];
    const rows = await req.app.db.rows(
      req.app.db
        .select({
          id: entities.id,
          type: entities.type,
          name: entities.name,
          deleted_at: entities.deleted_at,
        })
        .from(entities)
        .where(and(eq(entities.user_id, uid(req)), inArray(entities.id, ids))),
    );
    const aliases = await aliasesOf(
      req.app.db,
      rows.map((r) => r.id),
    );
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      name: r.name,
      aliases: aliases.get(r.id) ?? [],
      deleted: r.deleted_at !== null,
    }));
  },

  'GET /api/birth/lunar-to-solar': ({ query }) => {
    try {
      const { birth } = storedBirth({
        calendar: 'lunar',
        lunar: {
          year: query.year,
          month: query.month,
          day: query.day,
          leap_month: query.leap_month,
        },
        ...(query.time ? { time: query.time } : {}),
        tz: query.tz,
        time_known: 'exact',
      });
      return { found: true, solar_date: birth.datetime.slice(0, 10), datetime: birth.datetime };
    } catch (e) {
      // the same refusal the entity form would get on save: a day this calendar lacks is an answer
      if (
        (e as { errors?: { code: string }[] }).errors?.some((x) => x.code === 'LUNAR_DATE_INVALID')
      )
        return { found: false, solar_date: null, datetime: null };
      throw e;
    }
  },
} satisfies Partial<Handlers>;
