# ADR-0010: Web styling with design tokens and Svelte scoped CSS, not Tailwind

Status: accepted, 2026-11-01

SPEC §14.1 recommends Tailwind. The web app instead uses CSS custom properties as design tokens
(`apps/web/src/lib/styles/tokens.css`) and Svelte's built-in scoped `<style>` per component, with a
handful of global classes (`.control`, `.stack`, `.cluster`, `.surface`, `.visually-hidden`) in `base.css`.

- **Why:** the design system is token-first (colour, type, space, radius, elevation, motion). With
  scoped CSS each component reads those tokens directly, and markup stays readable. Tailwind would add
  a build plugin and a second vocabulary over the same tokens without removing any CSS we write.
- **Themes:** every colour is `light-dark(<light>, <dark>)`; `color-scheme` (auto, or forced by
  `data-theme` on `<html>`) picks the side, so each colour is defined once and the manual toggle needs
  no duplicated dark block. A pre-paint external script (`static/theme.js`) applies the saved choice.
- **Contrast is tested:** `tokens.test.ts` computes WCAG 2.2 ratios for every text/background pair in
  both themes (4.5 for text, 3 for control boundaries and focus rings) and fails the build otherwise.
- **CSP:** no inline `style` attributes in markup (the server's CSP blocks them); dynamic values go
  through `style:` directives, which Svelte applies through CSSOM.
