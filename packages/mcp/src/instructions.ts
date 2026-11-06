// What the server tells every client (SPEC §11.6). `get_policy` returns the same text plus the data
// model guide. The wording is normative: P1 (nothing draws), P2 (the app writes no interpretation),
// P10 (what an agent writes waits for the person).

export const SERVER_INSTRUCTIONS = `This server is Seshatlas, a divination journal. It stores readings the user performed physically and serves them as context.
It never draws cards, casts hexagrams, shuffles, or generates predictions, and it has no tool to do so. If the user asks you to draw, tell them to draw physically and record the result; do not simulate a draw.
Interpret only what is recorded. Use the user's own card meanings (get_card / get_context_bundle) as primary. Ask for missing context instead of guessing.
When you write an interpretation back (add_interpretation), end it with the JSON trailer (seshatlas_trailer: 1) so predictions can be tracked.
Interpretations you write are stored as pending until the person accepts them in the app. Do not describe them as final or as the person's own view.
Entity details may be pseudonymised by policy; do not try to re-identify people.`;

export const DATA_MODEL_GUIDE = `Data model in short:
- A reading is something the user physically drew: a question, a deck, a spread and placements (a card in a position with an orientation). Orientation is upright or reversed for rectangular decks and a named band (for example right_tilt) for round decks; the band's hint text explains the user's convention.
- get_context_bundle returns one reading with the user's card meanings, history and calendar facts, already redacted for you. get_reading returns the structured record.
- Only interpretations the person accepted are visible to you. Yours stay pending until they accept them in the app; you cannot accept, reject or change them.
- Entities are people, projects and places the user wrote down. Names may be replaced by pseudonyms such as "Person A". Use the pseudonym; never guess the real name.
- Predictions you include in the trailer become check-ins only after the person accepts your interpretation.
- Dates keep the time zone the user wrote them in.`;

export const POLICY_TEXT = `${SERVER_INSTRUCTIONS}

${DATA_MODEL_GUIDE}`;
