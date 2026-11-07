// jsdom has no Popover API. This stand-in does the parts of the spec that <Hint> relies on, so a component test can drive it:
// a `popovertarget` button shows, hides or toggles its popover; showing an `auto` popover closes the others; Esc closes the
// last one; a click outside closes all of them; and every change fires `toggle` with `newState`. The real browser is checked
// in e2e/tests/m80-beginner-hint.spec.ts.
const opened = new Set<HTMLElement>();

function change(el: HTMLElement, newState: 'open' | 'closed') {
  const event = new Event('toggle');
  Object.assign(event, { newState, oldState: newState === 'open' ? 'closed' : 'open' });
  el.dispatchEvent(event);
}
function show(el: HTMLElement) {
  if (opened.has(el)) return;
  for (const other of [...opened]) hide(other);
  opened.add(el);
  el.setAttribute('data-popover-open', '');
  el.style.display = 'block'; // jsdom's stylesheet hides every [popover]; an open one must be reachable by role queries
  change(el, 'open');
}
function hide(el: HTMLElement) {
  if (!opened.delete(el)) return;
  el.removeAttribute('data-popover-open');
  el.style.removeProperty('display');
  change(el, 'closed');
}

let installed = false;
export function installPopover(): void {
  if (installed) return;
  installed = true;
  HTMLElement.prototype.showPopover = function (this: HTMLElement) {
    show(this);
  };
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
    hide(this);
  };
  document.addEventListener('click', (e) => {
    const target = e.target as Element;
    const invoker = target.closest('[popovertarget]');
    if (invoker) {
      const popover = document.getElementById(invoker.getAttribute('popovertarget') ?? '');
      const action = invoker.getAttribute('popovertargetaction') ?? 'toggle';
      if (popover) {
        if (action === 'hide' || (action === 'toggle' && opened.has(popover))) hide(popover);
        else show(popover);
      }
      return;
    }
    for (const el of [...opened]) if (!el.contains(target)) hide(el);
  });
  document.addEventListener('keydown', (e) => {
    const last = [...opened].pop();
    if (e.key === 'Escape' && last) hide(last);
  });
}

/** Between tests: whatever is left open belongs to a component that was unmounted. */
export function resetPopovers(): void {
  opened.clear();
}
