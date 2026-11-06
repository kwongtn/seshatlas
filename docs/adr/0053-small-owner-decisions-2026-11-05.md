# ADR-0053: Three small owner decisions (2026-11-05)

Status: accepted, 2026-11-05. SPEC.md and README.md were not touched.

## 1. The one real rule says so, with a straight face

In Settings, Permissions, "Things no app may ever do", the last entry ("Draw or pick a card for you") is the product's real rule (P1). It now
carries a visible badge, "Not a joke. Really." (`这条不是玩笑。真的。`), and a dry one-line aside ("Everything else here is decoration. This one is
load-bearing."), and a screen reader hears "This one is a real rule." before the name. The mark is text plus an icon, never colour alone. The
jokes keep their order, stay inert (no control, nothing focusable) and are still never sent anywhere.

## 2. A second confirmation before powerful permissions are given

When a high-risk permission is ticked, **Allow** in the permission-request dialog and **Approve** on the OAuth consent screen open a second
step (`HighConfirm`): it names the app and each powerful permission with its plain-language line, offers "Yes, give it this/these" and "Go back",
starts on "Go back", and Escape goes back (nothing is sent). With only low or medium permissions ticked nothing changes. On the consent screen
the question is asked only for powerful permissions the app does **not hold yet**: a returning app that keeps one it already has (decision 23,
ADR-0036) is not asked again, because nothing new is given. The server is untouched and stays the authority: it grants exactly the scopes in the
request body. The Settings "Allow" for a single high-risk permission already had its own confirm (`mcp.ov.confirm`). Closes M4.1w-2.

## 3. Horseshoe-7 and cross-6 are plain built-in packs

The owner confirmed the position meanings as written ("Confirm. As built-in packs"). `needs_owner_review: true` is gone from both spreads in
the generator (`scripts/generate-packs/spreads.ts`) and from `packages/packs/spreads/*/spread.yaml` (regenerated with the generator's own
`spreadYaml`, versions unchanged: a built-in whose content changes at the same version is replaced at start-up). The "unconfirmed" badge and notes
in the Library, the reading wizard and the reading page, and their strings, are removed. The optional `needs_owner_review` field stays in
`spread.v1.json` and the API view (SPEC A.5), so the schema is untouched; nothing in the UI reads it any more.

**For the owner: SPEC.md lines that still call them unconfirmed** (not edited): 1649 ("the owner should confirm against their own practice"),
1719 ("placeholder semantics ... MUST be confirmed with the owner before shipping as a built-in"), 1969 (item 6: mark both `needs_owner_review: true`
"until confirmed"), 2643 (§17 question 4). The position meanings in 7.9 are unchanged.
