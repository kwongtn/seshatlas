# Built-in guide packs

One folder per guide: `guide.yaml`, `terms/<locale>.yaml`, optionally `background/<locale>.yaml`, and `ATTRIBUTION.md`.
They install at boot as `source: builtin`, like the decks and methods, and the server build copies this folder into `dist/`.

How to write one: `docs/GUIDE-PACKS.md` and `docs/adr/0082-built-in-guides.md`.
The gate every guide must pass is `packages/packs/guides.test.ts`: zero errors, zero warnings, a `review` mark and a source on every item.
