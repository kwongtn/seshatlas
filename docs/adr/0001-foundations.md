# ADR-0001: Toolchain and repository conventions

Status: accepted, 2026-11-01

- **Runtime:** Node.js >= 22 (developed on 24). TypeScript throughout, ESM only.
- **TypeScript 6.x, not 7.** `svelte-check` (peer `^5 || ^6`) cannot use the native TypeScript 7 compiler yet. Revisit when it can.
- **Package manager:** pnpm 12 via Corepack (`corepack pnpm ...`). Native build scripts must be approved in `pnpm-workspace.yaml` (`allowBuilds`).
- **Internal packages are consumed as TypeScript source** ("just-in-time packages"): their `exports` point at `src/`. Vite, Vitest and `tsx` compile them, so there is no per-package build step to keep in sync. Only `apps/server` (esbuild bundle) and `apps/web` (static build) produce build output.
- **Lint and format:** Biome. **Tests:** Vitest; end-to-end tests use Playwright from `e2e/`.
- **Wire format = domain format = SPEC format.** JSON fields are `snake_case` exactly as in SPEC §5 and Appendix A, from the database column through the API to the browser. There is no camelCase mapping layer.
- **Errors:** RFC 9457 `application/problem+json` with a stable `code`.
- **P1 guard:** `scripts/check-no-randomness.mjs` runs in `pnpm check` and CI.
