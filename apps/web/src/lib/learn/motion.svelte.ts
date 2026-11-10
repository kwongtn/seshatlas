// Reduced motion (plan 7): the system setting `prefers-reduced-motion` combined with the lab's own "Reduce motion" switch.
// The switch wins in either direction: once the person has set it, the system setting is not consulted.
export class Motion {
  /** The system setting, kept up to date. */
  system = $state(false);
  /** The lab's own switch: undefined until the person touches it (then the system setting decides). */
  lab = $state<boolean | undefined>(undefined);
  readonly reduced = $derived(this.lab ?? this.system);

  constructor(query?: MediaQueryList) {
    if (!query) return;
    this.system = query.matches;
    query.addEventListener('change', (e) => {
      this.system = e.matches;
    });
  }
}

/** A motion store that follows the browser's setting (the default instance below is the one the labs share). */
export function createMotion(
  match: ((q: string) => MediaQueryList) | undefined = globalThis.window?.matchMedia?.bind(window),
): Motion {
  return new Motion(match?.('(prefers-reduced-motion: reduce)'));
}

export const motion = createMotion();
