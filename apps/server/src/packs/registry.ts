// In-memory view of the installed packs (the `packs` table). Rows carry the engine's LoadedPack, so
// requests never re-parse YAML. Reloaded after every install.
import type {
  LoadedDeck,
  LoadedGuide,
  LoadedMethod,
  LoadedOverlay,
  LoadedPack,
  LoadedPrompts,
  LoadedSpread,
  PackKind,
  PackManifest,
} from '@seshatlas/core';
import { PackRef } from '@seshatlas/core';
import { asc } from 'drizzle-orm';
import compare from 'semver/functions/rcompare.js';
import type { Db } from '../db/open.js';
import { packs } from '../db/schema.js';

export type PackRow = typeof packs.$inferSelect;
export type Installed<P extends LoadedPack = LoadedPack> = PackRow & { loaded: P };

export const refOf = (row: { pack_id: string; version: string }) => `${row.pack_id}@${row.version}`;

export class PackRegistry {
  private rows: PackRow[] | undefined;

  constructor(private readonly db: Db) {}

  reload(): void {
    this.rows = undefined;
  }

  /** Every installed pack: by id, newest version first. */
  all(): PackRow[] {
    if (!this.rows) {
      this.rows = this.db.select().from(packs).orderBy(asc(packs.pack_id)).all();
      this.rows.sort((a, b) =>
        a.pack_id === b.pack_id ? compare(a.version, b.version) : a.pack_id < b.pack_id ? -1 : 1,
      );
    }
    return this.rows;
  }

  manifests(): PackManifest[] {
    return this.all()
      .filter((r) => r.enabled)
      .map((r) => r.manifest);
  }

  byRef(ref: string): PackRow | undefined {
    return this.all().find((r) => refOf(r) === ref);
  }

  /** A pinned ref, or a bare id resolved to its newest enabled version. */
  resolve<K extends PackKind>(kind: K, idOrRef: string): Installed<Narrow<K>> | undefined {
    const row = PackRef.safeParse(idOrRef).success
      ? this.byRef(idOrRef)
      : this.all().find((r) => r.pack_id === idOrRef && r.enabled);
    return row && row.kind === kind ? (row as Installed<Narrow<K>>) : undefined;
  }

  ofKind<K extends PackKind>(kind: K): Installed<Narrow<K>>[] {
    return this.all().filter((r) => r.kind === kind) as Installed<Narrow<K>>[];
  }

  isLatest(row: PackRow): boolean {
    return this.all().find((r) => r.pack_id === row.pack_id && r.enabled) === row;
  }

  /** Enabled overlay packs targeting a deck id. */
  overlaysFor(deckId: string): Installed<LoadedOverlay>[] {
    return this.ofKind('overlay').filter(
      (r) => r.enabled && r.loaded.manifest.overlay_for === deckId,
    );
  }
}

type Narrow<K extends PackKind> = K extends 'deck'
  ? LoadedDeck
  : K extends 'spread'
    ? LoadedSpread
    : K extends 'overlay'
      ? LoadedOverlay
      : K extends 'prompts'
        ? LoadedPrompts
        : K extends 'method'
          ? LoadedMethod
          : K extends 'guide'
            ? LoadedGuide
            : LoadedPack;
