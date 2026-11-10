// Whether the learners' routes answered the last time a lab asked (plan 10 "Offline"): the section needs the user's own server for
// every number, and says so in one place (the shell) when it cannot be reached. The three labs' network files report here; nothing is
// stored, and the answer of any request, even a refusal, means the server is there.
class LearnLink {
  /** The last request failed before any answer came back. */
  unreachable = $state(false);

  heard(reached: boolean): void {
    this.unreachable = !reached;
  }
}

export const learnLink = new LearnLink();
