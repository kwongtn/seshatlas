// The one question about Beginner mode (ADR-0078) comes at the END of first-run setup, once. Setup raises this flag when
// the account has just been created; the layout then shows the question instead of the app until it is answered.
// A reload in between loses it on purpose: an interrupted setup is never asked again, and Settings has the switch.
let ask = $state(false);

export const firstRun = {
  get ask(): boolean {
    return ask;
  },
  set ask(value: boolean) {
    ask = value;
  },
};
