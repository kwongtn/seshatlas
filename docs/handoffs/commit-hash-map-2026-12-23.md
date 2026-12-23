# The commit hash map of the history rewrite (2026-12-23)

The owner decided on 2026-12-23 to rewrite the whole history once: author and committer are `Kwong Tung Nan <tungnan5636@gmail.com>` on every commit (21 carried another address), and the old commit signatures were removed. Files, dates, messages and parents are unchanged, but every commit got a new hash. The hashes cited in the docs and code comments were updated to the new ones. Commit messages were not changed: a hash in a message written before this rewrite is in the left column.

`git log` order, oldest first.

| old | new | subject |
|---|---|---|
| `ebb9cee9ae88` | `abd80c2f4011` | docs: add the owner's original SPEC and README drafts |
| `c7471710d38c` | `36d30b22bc94` | chore: workspace tooling, CI and licence |
| `3c314b29d838` | `f3ef9d3937a4` | docs: bring SPEC and README up to date with the build |
| `a5af196b5b14` | `968bca921923` | feat: generated JSON schemas, fixtures and repo scripts |
| `9d10bf296331` | `ae94097060e2` | feat(core): domain model, bundles, method adapters and chart providers |
| `674832067c4a` | `aa8fdd22f811` | feat(packs): built-in decks, spreads, method packs, chart-data packs and prompts |
| `ca94c468622c` | `756cb5ca3063` | feat(cli): seshatctl and the MCP stdio package |
| `56fffcbb4292` | `a8c140f23ed4` | feat(server): API, storage, OAuth 2.1 and MCP server, ephemeris backends |
| `47c49c40b21b` | `a75e0efdc314` | feat(web): SvelteKit app with en, zh-CN and zh-TW |
| `9478bf765f22` | `ff92d8b4dd65` | test(e2e): Playwright browser tests and harness |
| `0aa7b194a1ca` | `800397338545` | feat(deploy): Dockerfile, Compose, Caddy and Kubernetes manifests |
| `6443820088dc` | `05847785ad51` | feat(skill): Seshatlas agent skill |
| `5a615c1eeac7` | `d341363e05c3` | docs: architecture decisions, security reviews, plans and handoffs |
| `cfcfb921cb4f` | `3f4a3b18f4b0` | docs(rules): commit-as-you-go procedure and owner decisions of 2026-11-06 |
| `7888ff225df6` | `bad137b90922` | feat(licence): AGPL-3.0-or-later instead of AGPL-3.0-only |
| `f34f7e827684` | `8c273ff37743` | docs(plan): milestone order, M7/M8 defaults accepted, MU after M9, PostgreSQL planned |
| `092be1f6dd57` | `799b0905562a` | docs(spec): licence or-later, MU after M9, M11 planned with a required migration path |
| `d94054bbe455` | `a0e3579d4ce0` | docs(m11): SQLite-to-PostgreSQL migration pathway as a standing requirement |
| `8846bb7ad01b` | `15bfcf1a4eff` | feat(scripts): SQL portability guard for the SQLite-to-PostgreSQL pathway |
| `d00cdcaa7af9` | `efccd9dd1b41` | feat(ephemeris): bundle the standard Swiss Ephemeris data files in the server |
| `89dcdecd6d2a` | `8f6a47380eb4` | feat(charts): a chart language setting, apart from the interface language |
| `d6797771272c` | `461565a03478` | feat(web): consent is a status line with Change and History, not a section |
| `ebdb1d2d6bd0` | `81da33f9f2b8` | feat(web): About note on how Seshatlas was made (vibe-coded) |
| `171b1eeb893b` | `58aec4c06081` | docs(ephemeris): ADR-0057, bundled Swiss Ephemeris data files |
| `ba2b62556cd0` | `7246f5a06a0b` | feat(web): ephemeris block shows the bundled data files, their years and a link for more |
| `7125ef56b311` | `952185b8ae49` | fix(web): put the ephemeris strings and tests in the right place |
| `b109437e2ea6` | `e150d17f70fd` | feat(web): choose the language of the birth charts on the charts themselves |
| `750307b64d68` | `ee95475f0fcc` | test(e2e): chart language specs, ADR-0058 and wording rows |
| `7716cc16b8c0` | `d4c405df466d` | docs(spec): the Swiss data files are bundled, not optional |
| `e69b83166cde` | `768ec7b9ebdb` | test(e2e): m3-zh looks for the consent status group, not the removed section |
| `a52a67dbf5dc` | `8e850a8a2de4` | docs(deploy): PostgreSQL (M11) is planned with a required migration path, not parked |
| `d83ad1fbc48f` | `51c3c516b9a6` | docs(ideas): plan for M8.5 learners' section |
| `3d6eebeb77d7` | `fc44d9c056bd` | docs(ideas): plan for MRE reverse-engineer (birth time rectification) |
| `535574698a8b` | `e39dd43cf22d` | docs(ideas): MRE plan, use a fixed-shift control instead of random shifts |
| `ccb704290e74` | `58c865825694` | feat(web): always draw the western wheel; one switch for written details |
| `fea595318617` | `40980f5a67e3` | docs(adr): 0062 exports and consent are one card, amends 0061 |
| `fa10d033b2ef` | `6a310bf5cd5f` | feat(web): one exports and consent card above the stories on the person page |
| `8cc8674bfe4e` | `5bd49ea9b1e9` | docs(spec): add M8.5 and MRE milestones, rectification adapter, cases mirror area, birth reliability |
| `c74f44303074` | `b74d030480b2` | test(e2e): western wheel is always drawn, one 'Show written details' switch |
| `2cbb794eb6dd` | `05432c83b930` | fix(web): the exports card says 'Show the real name', not 'None'; TRYING-IT-OUT follows the card |
| `4cdc4d3004f3` | `451b77afcb72` | docs(ideas): record owner answers in the M8.5 and MRE plans |
| `e516881f8c53` | `55075bd3d616` | feat(web): geometry and lookups for the 八字 sky at birth ring |
| `3cd486f532f1` | `eaacbd1e2c16` | feat(web): pillars picture and sky at birth (天体图) on the 八字 tab |
| `948442846152` | `20e6d91b44ae` | docs(adr): 0063 八字 pictures (screen-only slice of M7.3), with an e2e check |
| `b8051dca21c8` | `41a2bdd3ea7a` | docs(ideas): M7 plan notes the western wheel is always drawn now |
| `66f5c74bec26` | `324c3573cd1c` | docs(readme): add M8.5 learners' section and MRE reverse engineer to the roadmap |
| `4aac6f9b32e5` | `f17ffbe8a130` | docs(adr): 0064 chart scene in core (M7.0a) |
| `fd8edaf7b046` | `a04cbc7de8c4` | feat(core): own drawn CC0 glyph set and a closed path-data grammar |
| `3ca624e1cc0c` | `61ccb397a99a` | feat(core): chart scene model, tones and the closed-vocabulary SVG serializer |
| `29214b0ca8f7` | `a7a638c81945` | feat(core): Western wheel scene builder with golden SVGs; web wheel geometry now from core |
| `144f15a1b1a6` | `20641f372206` | feat(core): language independent keys and the 四化 table in the 紫微 payload |
| `92b026ecc98a` | `2bb0e1ae5f64` | feat(web): SceneSvg draws a chart scene as DOM with tokens and no raw HTML |
| `4c8457eca97b` | `c8c28d89ddf9` | feat(web): the Western wheel is drawn from the core scene |
| `4b221b9148fb` | `261ebb54bca1` | docs(adr): 0064 web renderer section (M7.0b) |
| `207f529db2a9` | `0de7b214d93d` | feat(core): 四化 tones, 紫微 layers and roles, shared closed-SVG test helper |
| `a1f425951f98` | `1fd6b8ef4d2e` | feat(core): 紫微 chart scene builder with 三方四正, 飞化 and golden SVGs |
| `13f4c86a87b3` | `e7df70e7176b` | docs(adr): 0065 紫微 scene and payload keys (M7.2a) |
| `9ce0f7c4a77c` | `f7316341d95b` | feat(core): five element tones and the 八字 layer names for the scene |
| `421083e8026b` | `cea22695d377` | feat(core): the 八字 sky geometry lives in the scene core |
| `9a14eaf91d4b` | `c98b0271299e` | feat(core): export the 八字 sky geometry from chartviz |
| `2ba4a37eaa20` | `26465fba9fab` | refactor(web): bazi-sky re-exports the core geometry |
| `891676f2cbc0` | `82af2ad91b2c` | feat(core): hidden scene layers, the Western layer names and a transit tone |
| `dcd331b25421` | `5d43a0f05fde` | feat(core): 八字 pillars and sky ring as scenes (M7.3a) |
| `81d4eb5576e6` | `9272bed0690e` | feat(core): export the 八字 scene builders from chartviz |
| `50061f5b1392` | `a4df5b64effa` | docs(adr): 0067 八字 scene in core (M7.3a) |
| `3d4099bb7cb2` | `098da5959702` | feat(core): the complete Western scene: layers, full density, links, aspect grid, counts, transit ring |
| `6cfd8d9a2b04` | `9967ee8bba0c` | feat(core): export the Western layers, grid, counts and transit constants |
| `87ad5b677de4` | `38f54e311cf3` | docs(adr): 0066 the complete Western scene (M7.1a) |
| `1d8c68689aed` | `ff520c9c9bcc` | docs(core): mark the major or minor by aspect id as a shortcut |
| `c6f6445185bd` | `53f428188725` | feat(web): generic interactive chart figure with pin, roving focus, layers and zoom |
| `ba43104fa6c1` | `0fecd5e9f3cb` | feat(web): 紫微 palace picture through the generic figure, table kept as the text twin |
| `5ac5ad18b14e` | `75e9fb774230` | test(e2e): 紫微 picture keyboard walk, pin, 飞化 and axe in a real browser |
| `dfabfeef5878` | `8150d3263e17` | docs(adr): 0068 chart interaction layer and the 紫微 picture (M7.2b) |
| `fdd95f43ce0c` | `eeeaaabc1a84` | feat(web): catalog words for the 八字 scene pictures and the pillar order switch |
| `fab6a68d5367` | `6e557bed9c77` | feat(web): catalog strings for the interactive Western wheel (en, zh-CN, zh-TW) |
| `9bb85b6cd912` | `ab71066264fb` | feat(core): chart file header, server-owned strings in three languages, chart record fields |
| `940adda55fb7` | `dfdb7a6323f7` | feat(server): static SVG chart export with consent, chart and place gates, record and limits |
| `b06241bab7e8` | `f4bc52ad2de3` | test(server): export-privacy matrix, preview parity, record, failure and limit tests for the SVG export |
| `a9c9b6b5baea` | `20003cb88af1` | docs(adr): 0071 static chart SVG export (M7.5a) |
| `8d0fa647db4d` | `72c20e01af3c` | feat(web): 八字 pillars picture and sky ring drawn from the core scenes through the generic figure |
| `772d82e4ffe8` | `ef35c7e5c8fc` | test(e2e): 八字 pictures keyboard walk, pin, order switch, hit areas, phone and axe in a real browser |
| `1fd8395aa3fc` | `b79cd82d8481` | docs(adr): 0070 八字 pictures on the scenes and the generic layer (M7.3b) |
| `f5c454ae393b` | `bff4a8c6fc0b` | refactor(server): use the settings document directly in the chart export |
| `964f0f5d7968` | `2501b7eb5990` | feat(web): plain words for the zodiac in the Western wheel description |
| `f4e0fa79ebca` | `96826299fdfc` | feat(web): chart figure takes hit shapes, a layer choice to bind, a below snippet and a wider cap |
| `23291feb3402` | `19de193e8f8b` | feat(web): the Western wheel is an interactive picture with chips, layers, the aspect grid and the counts |
| `dddc2a3b0f88` | `8079f5e1293f` | fix(web): the counts table wraps when the written details are hidden |
| `21deef021116` | `cd5b38e07075` | test(e2e): Western wheel keyboard walk, chips tap, aspect-line click, layers, counts and axe |
| `30e100d31222` | `e6bf1e641f08` | docs(adr): 0069 the Western wheel as an interactive picture (M7.1b) |
| `bc10c8d2c232` | `8d9e8c84556c` | feat(web): words for the person-page chart card and the print view |
| `6797b8b904d9` | `e4a02b506f40` | style(web): wrap the approximate-time card string |
| `3e783bcdeb9b` | `244f7b8f821f` | refactor(web): shared chart view, scene words and fix links; the Charts section opens on the chart last looked at |
| `6b019faf6fa1` | `6ed246f28f05` | feat(web): words for saving a chart as a picture (M7.5b) |
| `983e74560700` | `b2aafe86adc9` | feat(web): the print view of a chart, /entities/:id/chart/print |
| `6b97a5402b66` | `862b61e0c509` | feat(web): the Save as a picture dialog for chart SVG files (M7.5b) |
| `76deded76558` | `3ebbae926bb7` | feat(web): the pictures publish what they show now, for the picture export |
| `f550fbe5b36d` | `30635bf0764d` | feat(web): the chart at a glance on the person page |
| `f60fbd10410f` | `e27bcd055f8c` | feat(web): picture files read as saved files under What has left the system (M7.5b) |
| `f7d170a31066` | `3fa3b5439092` | test(web): the picture dialog, its explanations and the raw fetch (M7.5b) |
| `e0930955fc1d` | `3c019c7cb763` | fix(web): print view fits the sheet (tall wheel, wide tables, white canvas); tests for the print view and the Charts link |
| `36f52cf63c1f` | `a64544c09c87` | feat(web): the record list reads again after a picture is saved; e2e for the picture export (M7.5b) |
| `c8fc915db1ed` | `3e8f00047f58` | feat(web): one line above Download that is always in sight: anyone who gets the file can read the birth date and time |
| `474001de5f57` | `d080df7d9f29` | fix(web): the print view takes the light theme by attribute, so a dark app still prints a white sheet |
| `4bfc6ee46ce8` | `a7633055ccf9` | test(e2e): chart card and print view journeys, and ADR-0072 |
| `27c3581cec54` | `083be89551d3` | docs: ADR-0073 the picture export dialog, and how to try it (M7.5b) |
| `fa16754b275b` | `90b2aa45c8cb` | fix(web): the picture dialog opens on its first choice, not on Close |
| `b2502e3ec017` | `901cd4b0ab6c` | feat(core): the closed vocabulary of chart text, cut from Noto Sans SC/TC as outline data |
| `9f0773e59af9` | `d5bfb941ce6b` | feat(core): outlined text mode for the chart serializer (live text unchanged) |
| `aa30dbc55c47` | `1aa9494d862c` | feat(server): outlined text by default and PNG export on the chart export route |
| `36357aca3739` | `b34a64aebcfe` | docs: the Noto Sans outlines are listed in the notices and ship with their OFL text |
| `772812767cbf` | `a14cbd7c73ae` | test: Docker smoke script that proves chart PNGs carry glyphs in the font-less image |
| `536cd28e8bb6` | `5a2ed00e4dab` | docs: ADR-0074 outlined text and PNG export (M7.6) |
| `49a67f4832f4` | `23d217167118` | fix(core): the outlines default of text_mode is applied by the server, not the schema |
| `21fb911eae39` | `a86a3a5b0434` | feat(web): words for the SVG or PNG choice, text drawn as shapes and the missing-glyph refusal |
| `568ada30ad57` | `799980f621d6` | feat(web): the export dialog offers SVG or PNG, drawn or editable text, PNG size and background |
| `4308d56beecc` | `57ccb631db81` | feat(web): words for chart styles and the Appearance part of Settings > Charts |
| `6ede21085b3b` | `d49317882436` | test(e2e): PNG download, drawn-shape SVG and the missing-glyph refusal in a real browser |
| `32362dcd2e94` | `f346746459b5` | feat(core): chart-style packs, a style applied to the scenes and the file serialiser (M7.7) |
| `8d501ad89338` | `abe80c3d86f1` | fix(web): keep the export preview in view beside long controls and bring a refusal into view on a phone |
| `c32e87077d18` | `7302e2a2a7c0` | docs: the export dialog's SVG and PNG choices, each sentence with its test (ADR-0073 amended) |
| `00fc32d30b23` | `c86739f6a87c` | feat(server): chart styles are chosen per picture family, used by exports and recorded (M7.7) |
| `ff2e59928cb4` | `31a1c7e56066` | feat(web): Settings > Charts > Appearance, and the chosen style drawn on the pictures (M7.7) |
| `9cddba2e0a14` | `46d2181473c4` | fix(web): the wheel's aspect legend and body chips follow the chosen style |
| `36fda072d8ff` | `5ef0af233a9d` | docs: ADR-0075, the chart style pack guide with a tested example, and how to pick a style (M7.7) |
| `d36650ba99ee` | `72c5e389e602` | test(e2e): choose the print style, see it on the wheel, save a file and find the style in its footer and record (M7.7) |
| `4bec49d225d4` | `f4ab0ebcf0e1` | test: Docker smoke script that proves the built-in chart styles ship and are used by an export |
| `e852d9e3c123` | `007f09e6cef3` | chore(i18n): regenerate the Traditional conversion table |
| `c8ef190e54bd` | `627bbf2ea022` | fix(web): the Packs page loads the charts words for the chart styles it lists; e2e follows |
| `3b8a37eca5e3` | `6d91a5082bfd` | fix(core): the chart record accepts every pack ref as its style, and outlined text takes only finite numbers (O2, O3) |
| `57c6ff81ca43` | `e874832563af` | fix(server): the full header's birth place takes the bundle's text redaction, and the style sample is served with the API policy (O1, O4) |
| `8587ace7dbac` | `d1eee9baf49c` | fix(server): the full header's birth place also hides the names of other people in the diary (O1, ADR-0031) |
| `99864c5e72ca` | `4d77408910f6` | chore(server): the sample route's comment names the right finding (O4) |
| `bf00ad944c0b` | `a21a453670e8` | docs: M7 independent review (O1-O10) and ADR-0076, the privacy fixes |
| `87de566e2742` | `7cbb997a0651` | fix(core): a long 紫微 centre line continues on a second line, and the English export says "Yang female" (review P3, P4) |
| `b1596a226a1d` | `a811a42dba28` | fix(server): a picture of an approximate birth time says so under its header (review P1) |
| `2efc5a2c6ad1` | `d1da739880b7` | fix(web): focus stays inside the export dialog when Stop waiting or Try again goes away (review P2) |
| `b8eb9dfc8ea8` | `c31704bf61e9` | fix(web): forced colours keep a lit symbol readable, and the body chips are one tab stop (review P5, P7) |
| `f691ddedaf63` | `972bb5f0a4f3` | fix(web): the app opens where the browser blocks site data (review P6) |
| `c6e3d9e678ff` | `967f75f06613` | fix(web): the 紫微 table holds the 大限 range, 长生 stage, 神煞 and 来因宫 that every cell draws (review P8) |
| `f7c726e4f2e7` | `1f2bf2eeda12` | test(e2e): the M7 review fixes in a real browser; the packs page counts the three built-in chart styles |
| `9140dc3d19ca` | `48ad0a40bbe8` | docs: ADR-0077, the M7 review of the web and drawing side (P1 to P14), and what a person now sees |
| `7c5f6779a383` | `cbaa9eea87b5` | docs: M7 chart images is built (status in the implementation brief and the plan) |
| `f552122b4059` | `0a6f17b5763f` | feat(core): beginner_mode and help_asked_at in the settings document |
| `ee1e93c7e207` | `8dc548eb60ed` | feat(web): Beginner mode switch, the (i) toggletip and the first-run question (M8.0) |
| `8a67ea0da379` | `c782dd404ef3` | docs(spec): the guide pack kind for M8 (section 6.10, Appendix A.12 to A.14) |
| `8a70b718c635` | `ae324a31d8f0` | docs: SPEC edit round 4 (decision 29), its log, and the guide proposal it applied |
| `d51f8a753ffb` | `b204733c8100` | feat(web): the zh-TW help texts load with Beginner mode, not with the locale; two sample (i) in Settings |
| `4fa8ea8e8174` | `875042c535c7` | test(e2e): Beginner mode in a real browser, and the first-run question in the setup specs (M8.0) |
| `54022db069de` | `7447b65cac08` | docs: ADR-0078, the M8.0 status file, a Beginner mode note in TRYING-IT-OUT, and the M8 row (M8.0 built) |
| `a2efc521086f` | `5d063b4f11ca` | chore: Biome skips the graphify-out folders (generated by the graphify plugin) |
| `736625b489ad` | `9ee1bbb8b858` | feat(web): Beginner mode app help, group 1: reading, card, library and deck screens (M8.2) |
| `7c50583042ab` | `e8efd1351539` | feat(web): Beginner mode app help, group 3: statistics and the person page (M8.2) |
| `317d17a8159f` | `213dce720a42` | feat(web): Beginner mode app help, group 4: export, paste and open loops (M8.2) |
| `cc66711ec6ad` | `9c0c3b87da92` | feat(web): Beginner mode app help, group 5: connected apps, permissions, consent and pending (M8.2) |
| `730f963e6980` | `d213012bd44e` | feat(web): Beginner mode app help, group 6: Settings sections (M8.2) |
| `1e80a01c82df` | `6f9beb867979` | feat(web): Beginner mode app help, group 7: search, tags, saved filters, follow-up (M8.2) |
| `d64f91f412ef` | `c02d4c6c2832` | feat(core): the guide pack kind (M8.1a): schemas, validator, P2 lint, scope merge, API contract |
| `289f1002a93d` | `355e8ef58307` | feat(server): guide packs (M8.1a): install, catalog, ETag views, active guide per scope, mirror |
| `7a415c7e7e6a` | `d9c137419c0d` | feat(cli): seshatctl pack validate handles guide packs and lists their drafts (M8.1a) |
| `4c17d96b2bcf` | `cb57070d8182` | docs: ADR-0079 the guide pack kind, the authors' guide, the M8.1a status file, and the M8 row (M8.1a built) |
| `c50e37d3bcc9` | `a66543a041e6` | test(server): the backup tar carries an installed guide and its packs row (M8.1a) |
| `c8526cb60f77` | `80ad49af7ef4` | docs+test: ADR-0080, M8.2 status, zh-CN wording for the owner, lazy Markdown in Hint, roles on the export page |
| `3cebc0907789` | `0a023a0a1b76` | docs: M8.2 status, the IMPLEMENTATION row was committed with M8.1a's |
| `97ef51c37ab9` | `be07404274be` | feat(web): guides in the web, the resolver tier, Settings > Packs > Guides and the Glossary page (M8.1b) |
| `c2bffb78e399` | `96a3856d8018` | test(e2e): guides in the web, the chooser, the Glossary, mode off and offline (M8.1b) |
| `ed841ef47bff` | `449054ddc455` | fix(web): a space after the comma in the Glossary's See also list |
| `b1cce864d6b3` | `a7ec35ac041c` | docs: ADR-0081 guides in the web, the M8.1b status file, a TRYING-IT-OUT note and the M8 row (M8.1 built) |
| `251284f96a49` | `7a51987726ec` | docs: M8.1b status, the whole-repo check and the full e2e run |
| `3b8a7e9e5ca0` | `c6fbb73ba626` | feat(packs): built-in guides install at boot, ship in the server build and pass a repository gate (M8.3 pilot) |
| `e689c7ca18ff` | `e38e61e0d520` | feat(packs): the built-in tarot glossary, 31 terms in en and zh-CN, all drafts (M8.3 pilot) |
| `5bc690604301` | `956829bd0b44` | test(e2e): the guides specs expect the built-in tarot glossary that boots with every server |
| `78e392990a55` | `abc3a579a860` | test(server): a built-in guide with changed content under the same version replaces the installed copy |
| `527a55df6179` | `23582655bbd3` | chore(i18n): regenerate the Traditional Chinese conversion table for the tarot glossary's Chinese text |
| `368a372a1894` | `13c6b4fdd830` | docs: ADR-0082 built-in guides, the M8.3 pilot status, the tarot glossary's unsettled Chinese wording, and the M8 row |
| `349138576a19` | `c53e956addd9` | feat(core): chart scene nodes carry a glossary term id, from a closed list per chart (M8.4a) |
| `c14e3ac144ec` | `e2e78ca46a7b` | feat(web): chart pictures explain their symbols in Beginner mode, with an (i) in the readout and a symbol legend (M8.4a) |
| `550a49ac8a29` | `852108e68d16` | test(e2e): chart terms in the pictures, with three fixture guides, and the toggle-off sweeps extended to the chart tabs (M8.4a) |
| `981ac7673e26` | `7bea276b33e9` | docs: ADR-0083 chart terms, the M8.4a status file and the M8 row (the hook is built, the chart glossary text is not) |
| `e67596408123` | `c8dd18903a06` | feat(packs): built-in Lenormand glossary, 12 terms in en and zh-CN (M8.3) |
| `a2bcdd371aa2` | `e60deffcfdda` | feat(packs): built-in playing-card glossary, 6 terms in en and zh-CN (M8.3) |
| `e4a7e33a2900` | `8e4845963360` | docs: M8.3 status of the Lenormand and playing-card glossaries |
| `aa86cfc5711a` | `40938e34a4a0` | feat(packs): built-in runes glossary, 13 terms in en and zh-CN (M8.3) |
| `c25b217a521d` | `61577e708bb9` | feat(packs): built-in I Ching glossary, 27 terms in en and zh-CN (M8.3) |
| `0871b42a629c` | `d33adc58310f` | feat(packs): built-in spreads glossary, 10 terms in en and zh-CN (M8.3) |
| `9a8e445abf87` | `1a29fd1dc64a` | docs: M8.3 status of the I Ching glossary |
| `92bf6fe3fac3` | `1b4d13c47376` | fix(packs): hexagram 12's line titles use the same colon as the other 63 |
| `d824479d27bb` | `eb5f1af1ab08` | docs: M8.3 status of the runes and spreads glossaries |
| `2f846774d256` | `90a29cc70554` | feat(packs): 八字 glossary guide, 35 terms in en and zh-CN (M8.4b) |
| `c6edcc988c99` | `610a39bd95e0` | test(server): guide tests no longer assume tarot is the only built-in guide |
| `9fdcfff771b3` | `d44815bb3d4a` | fix(packs): the guide gate installs methods too; iching and lenormand guides name their method and spreads again |
| `2d94c1501587` | `e4e72ba92654` | docs: M8.4b status file for the 八字 glossary (counts, sources, dropped terms, wording review items, gaps) |
| `0fc94ab0462a` | `60781abaf862` | feat(packs): built-in guide western-astrology-glossary, 73 terms in en and zh-CN (M8.4b) |
| `c3411dd02569` | `9ae537d2d6c9` | fix(packs): western-astrology-glossary keeps only aliases a source read supports |
| `34342cb4d6d5` | `1e97c9cedd0e` | feat(packs): built-in 紫微斗数 glossary guide, 62 terms in en and zh-CN (M8.4b) |
| `d656134c9cd4` | `00caaef9ee60` | docs: M8.4b status for the Western astrology glossary (73 terms, sources, gaps, unsettled zh-CN) |
| `723bf8fddf80` | `391a27a73351` | docs: M8.4b status file for the 紫微斗数 glossary (counts, sources, dropped terms, wording, gaps) |
| `b8a080e7c53c` | `9b81488f2792` | feat(core): chartTermFallback maps a chart term with no text of its own to its group term (M8.4c) |
| `45c9a31f5095` | `9f4d7aa9223e` | feat(web): chart marks with no text of their own show their group term's text, once in the legend (M8.4c) |
| `0b2f0247df52` | `216dd0cd1ea1` | test(packs): every chart term has text of its own or a group, or is named as a gap; CHART-TERMS.md prints which (M8.4c) |
| `738a2abf6e21` | `f65e98e5fb59` | feat(web): tradition hints on the wizard, library, card, spread and method screens (M8.3b) |
| `7ab35a83bbda` | `fdc4c54b6059` | test(e2e): the group-term fallback with the built-in guides, and the Venus case of m84 follows it (M8.4c) |
| `da8c53b4658f` | `47d7c9370bfc` | docs: ADR-0085 chart-term fallback and the M8.4c status file (coverage per chart, what is not verified) |
| `f3ca7274bc62` | `a6c17f7c033f` | test(e2e): tradition hints in three journeys and three languages, the pack note, the mode-off sweep and the budget (M8.3b) |
| `9cbcc08a1403` | `61bc5c1b39db` | docs: ADR-0084 tradition hints, the M8.3b status file and a TRYING-IT-OUT note |
| `ce214faa3eb9` | `8490fb2d782f` | docs: M8.3b status records the full e2e run (334 passed, 0 failed) |
| `b5b60a7c26f8` | `d0894aaefe1e` | chore(i18n): regenerate the Traditional Chinese conversion table for the nine built-in guides |
| `0354d7bddafa` | `b0c41dfa1376` | docs: M8 guides and Beginner mode wording for the owner's review |
| `39c333405d4b` | `cc3de988d8ff` | feat(scripts): citation check for the built-in guide packs (M8.3, plan 5.2 rule 6) |
| `6b93a28172f8` | `e8ea862c4d59` | feat(web): Background section for guide history and sources (M8.5) |
| `a983ef184d02` | `013aea7b9f11` | feat(scripts): citation check reads archive.org full text, ranks weak terms, flags short quotes |
| `481f99f31ffc` | `04ac89673d5a` | docs: M8 citation check report (223 URLs, 292 quotations, none broken, none missing) |
| `291be50831a5` | `4e0f66294965` | feat(web): mount the Background on the card, deck, spread and method pages, the wizard card panel and the chart tab (M8.5) |
| `531fb10c41f7` | `a72b5e627fcf` | test(e2e): backgrounds on every page, three languages, axe closed and open, and the off-mode sweeps (M8.5) |
| `8aa07d6d6e93` | `697041e25b77` | docs: ADR-0086 guide backgrounds in the web, the M8.5 UI status file and a TRYING-IT-OUT note |
| `cf0f22afb90e` | `eb29b190a42a` | feat(packs): tarot-glossary 1.1.0 background entries, tranche 1 (M8.5) |
| `f9d80189269d` | `0a9f8cf31bb0` | feat(packs): western-astrology-glossary 1.1.0 background entries, tranche 1 (M8.5) |
| `f35636870199` | `db6490d009a0` | fix(packs): tarot-glossary background zh-CN uses 主牌 for trumps and keeps unsettled names in Latin letters |
| `a0567476c864` | `ec8a2727aad1` | docs: M8.5 background entries tranche 1 status for tarot and Western astrology |
| `91286238a8e5` | `915bc7debc02` | test(server): the tarot guide test no longer pins its version or entry count |
| `1c48278ee552` | `6b4871d25f87` | feat(packs): I Ching background, 8 entries in en and zh-CN (M8.5 tranche 1) |
| `ac550e765b8b` | `21a3967b2722` | feat(packs): Zi Wei Dou Shu background, 4 entries in en and zh-CN (M8.5 tranche 1) |
| `fe09ba903505` | `1c014d37e2e2` | feat(packs): Bazi background, 5 entries in en and zh-CN (M8.5 tranche 1) |
| `698374aedc5d` | `494910bfc6a4` | fix(packs): I Ching background cites the Cambridge Core abstract page directly |
| `c820a4956f6b` | `4e535316f780` | fix(packs): I Ching background keeps Western names and series titles in Latin letters |
| `93913a2418e5` | `0221ba672c96` | docs: M8.5 background tranche 1 status for the three Chinese traditions |
| `5da2d409b088` | `f408e03463a3` | feat(packs): lenormand-glossary 1.1.0 background entries, tranche 1 (M8.5) |
| `c475a3337a6e` | `be957b7bd023` | feat(packs): spreads-glossary 1.1.0 background entries, tranche 1 (M8.5) |
| `c5998af8a785` | `2c060090f3cd` | feat(packs): runes-glossary 1.1.0 background entries, tranche 1 (M8.5) |
| `fb2f349bef8f` | `348032b160ae` | docs: M8.5 background tranche 1 status for Lenormand and runes |
| `b13ea65780c7` | `b6c1d4daa6c3` | test(server): the Lenormand merged view tolerates the built-in guide's own entries after the chosen guide's |
| `55345c873061` | `f6181c44b7c2` | feat(packs): playing-cards-glossary 1.1.0 background entries, tranche 1 (M8.5) |
| `cec695add4d2` | `3ef4c256e9f5` | docs: M8.5 background tranche 1 status for spreads and playing cards |
| `271489711254` | `8ffb3e2cacd2` | chore(i18n): regenerate the Traditional Chinese conversion table for the background entries |
| `199487a95e84` | `3a05a573941c` | docs(packs): the I Ching glossary's attribution says it lists its targets |
| `e2cf55522559` | `bb2c003cd69c` | docs: first batch of backgrounds, wording and questions for the owner's review |
| `1ba757d0bedd` | `8fe68ca60bf7` | fix(web): reflow of the spread table, the (i) in a table head, Backups, Button labels and a badge |
| `3ceefc9a9cff` | `b5f15c2e6c50` | fix(web): the phone Pending link names its counts, and focus scrolls clear of the bars |
| `fc2121eae405` | `6a23ae4a1eb3` | test(e2e): m86 reflow and accessibility sweep of the Beginner-mode surfaces |
| `1387b9e0b761` | `26bed81d8e31` | docs: ADR-0087 and the M8.6 status for the reflow and accessibility sweep |
| `b9acee1bb7cf` | `96e5ec9858d2` | test(e2e): the chart tab shows the entries of its own method only, now that the built-in 八字 guide has backgrounds |
| `505d9354c69d` | `35179e646b05` | style(packs): Biome format of the chart-term coverage test |
| `c4a91f3ccb6b` | `09663c736c15` | docs: M8 Beginner mode is built (second batch of backgrounds and the owner's sign-off remain) |
| `6ccb12e0a378` | `ee445fc2cfe6` | test(server): a new reading gets a UUIDv7 id that sorts in creation order |
| `61fb97b2f9de` | `910d7916d1af` | feat(web): language toggle in the sidebar |
| `34c59af62fef` | `37f216315964` | fix(web): always-denied chips sit at the right edge of their row |
| `4bf55bdecf8a` | `dc5ff623e0f2` | feat(web): the Settings index marks the section on screen |
| `67f3c0247791` | `ef58e30a3a56` | style(web): the (i) popover is twice as wide, and its More text twice as tall |
| `05dda33810cf` | `7b1617711b7a` | style(web): wider page frames, close to /stats |
| `6527d84e8d79` | `b103241a5023` | feat(web): the (i) popover's More turns into a divider line when open |
| `6dcce2202993` | `117fddcc199d` | style(web): the open (i) divider uses the control-grade line colour |
| `1f56d8e7bdfa` | `3ef965a26102` | style(web): glossary sources are bulleted, the review chip sits at the right edge |
| `538e3abb38c0` | `0376464c78f6` | feat(web): the Settings page scrolls past its end, so the index marks the last section |
| `7002b6dfe5e7` | `61997ecf6d2a` | style(web): normal and wide page frames are both 78rem, narrow stays 48rem |
| `2769859a7356` | `bf612b817ef3` | feat(web): the sidebar language toggle offers English, 简体中文 and 繁體中文 |
| `360d1c42fafa` | `dde81a436d72` | docs: ADR-0088 records the web UI round after the M8.6 sweep |
| `2a96a302df00` | `b3573d71e152` | style(web): Background sources show disc bullets |
| `ee27b16e2f9b` | `d1e5f8da1446` | feat(web): Sources lists are collapsed behind a > disclosure |
| `f63a35e03468` | `a1a56c52ae26` | docs: ADR-0088 records the collapsed Sources lists |
| `81ac5861439e` | `0c1de35a4412` | fix(web): the method page's load returns nothing, not an array |
| `d19e9e8950b9` | `ecb9d5e084ec` | feat(packs): tarot-glossary 1.2.0 adds a history entry for each major arcana card |
| `f202746f30c4` | `36078dc99491` | docs: status of the tarot-glossary 1.2.0 card entries (M8.6 batch 2) |
| `c3ebcc1be366` | `845b7fdb9e3a` | fix(packs): two Waite citations in the tarot backgrounds name section 1, where the passages are |
| `18374c015c31` | `5e43784f811d` | feat(packs): runes-glossary 1.2.0 adds a history entry for each of the 24 Elder Futhark runes |
| `c3aa3ad4badd` | `b9bdc8fdd5ad` | docs: status of the 24 rune background entries (runes-glossary 1.2.0) |
| `8b18b66ca25e` | `99f20fadb458` | fix(web): the card page asks for the guide scope of its tradition, so a rune's background shows on its card page |
| `03e528e0f8d4` | `f3ede94dbc35` | chore(i18n): regenerate the Traditional Chinese conversion table for batch 2 of the backgrounds |
| `eec92a7f59db` | `7552384becfb` | docs: second batch of backgrounds, wording and questions for the owner's review |
| `652a0b1c8145` | `42855f327e40` | docs: M8 second batch of backgrounds is built (22 major arcana, 24 runes) |
| `09716817493e` | `06d19d21f7c4` | docs: M8.5 Learners' section is started (L0 and L2a running) |
| `fc4305df8b66` | `2b2982d6fb51` | feat(core): interpolation of ephemeris windows for the learners' section (M8.5 L0) |
| `08c781a0c14a` | `bd5cf66a0d50` | feat(core): 八字 flow layers for a list of instants (M8.5 L2a) |
| `710a5b258122` | `be4c739d3f19` | fix(core): 八字 flow reads 真太阳时 on the birthplace's solar clock, not the read zone's |
| `a4db040539cf` | `ce2d23ea905e` | test(server): latitude axis and window-backed westernFacts in the interpolation budget test |
| `0960cd30d69b` | `fdee3cce1bec` | fix(core): 八字 flow checks the chart, read and birth zones before it computes |
| `6c6a2142ec5a` | `429a6a57dbb5` | docs: ADR-0090 and the status of the 八字 flow provider (M8.5 L2a) |
| `888eb11fca4d` | `fa2902e9f29e` | docs: record the root check result in the L2a status |
| `7e3b5d6668c3` | `e4a560052fe8` | docs: M8.5 L0 spike and budgets (ADR-0089, status): window route proved, tiers, caps, per-frame cost, A1-A6 verdicts |
| `ccb6e9326ffc` | `ca4c58551ad5` | docs: decision 30, the owner's answer on the M7 amendments for M8.5 (adopt A1 only) |
| `2797d1702d6b` | `f2e091160682` | feat(web): learners' controls kit (M8.5 L4): axis slider, granularity ladder, live follow, fragment state |
| `8133cd66ac62` | `9ba3e742ed38` | feat(core): 紫微 flow layers, unit lists and the 流分/流秒 mapping (M8.5 L3a) |
| `2259576db2a6` | `06973fe3b301` | test(web): controls kit in a real browser (axe, keyboard, fake clock) and a harness proven absent from production |
| `ca4aed5c8346` | `ea965b7f9fab` | docs: ADR-0092 and the status of the learners' controls kit (M8.5 L4) |
| `157039e80e66` | `dc5c007c7561` | style(core): literal key for 立春 in the 八字 flow, so Biome passes |
| `f8ec8551932c` | `5da6715b60b1` | feat(core): reference ghost layer for the Western wheel, with ghostDisplacements (M8.5 A1) |
| `6f8d279b637e` | `9634f4604fe1` | fix(core): 紫微 flow spans survive iztro's birthday-mode leap-month quirk, more school and DST tests (M8.5 L3a) |
| `abaebc28d0a2` | `b9a729d101b2` | test(core): 流分/流秒 edges move by the 真太阳时 shift only (M8.5 L3a) |
| `4c1f617ff5d8` | `83eee1da0fda` | feat(web): ChartWheel takes a reference chart drawn as a ghost (M8.5 A1) |
| `a7ea1c030004` | `8d4c1c544fdc` | test(core): generous timeout for the iztro-heavy 紫微 flow tests (M8.5 L3a) |
| `83d77df19a3c` | `dd41a7eb59fb` | docs: ADR-0091 and the status of the 紫微 flow provider and the 流分/流秒 mapping (M8.5 L3a) |
| `d06cf582b991` | `8a10e23497b9` | chore: ignore the vitest JSON report folder |
| `f4ace67b90a1` | `9a77823a4d5d` | docs: ADR-0093 and the status of the Western wheel reference layer (M8.5 A1) |
| `f29b5c90021d` | `3213c1cb2a8e` | docs: M8.5 first wave wording flags and questions for the owner |
| `7402c670c84f` | `3b7ce7c5be4c` | feat(core): contracts, step tiers and caps of the learners' routes (M8.5 L1) |
| `db50d7da1103` | `8ae6b8a4efd5` | feat(server): POST /api/learn/sky-window and /api/learn/flow (M8.5 L1) |
| `4b4a66e3ecf9` | `097742590a74` | docs: ADR-0094 and the status of the learners' routes (M8.5 L1) |
| `c7a2015eaa12` | `d4fd29298e92` | test(server): loop-lag bound of the learners' routes scales with the work, not a fixed 100 ms (M8.5 L1) |
| `34e9be60c265` | `d6bb1f614a73` | docs: M8.5 L6 spike handoff, method and raw numbers of the time stack |
| `ea801f341386` | `a06ac296ac75` | docs: ADR-0096, verdicts on the M7 amendments A7 to A10 and the L6 slicing (M8.5 L6 spike) |
| `752ef92a2fdd` | `77006177258b` | feat(core): the 紫微 flow answer carries the natal chart (M8.5 L6a) |
| `229b1179c21e` | `d310f693296f` | docs: ADR-0097 started, the L6a status, and the natal chart gap closed (M8.5 L6a) |
| `9a05de7508b2` | `66ea70e59816` | feat(web): the Western lab of the learners' section on an unlinked route (M8.5 L5) |
| `d54f6440ffea` | `a722a4a8857c` | feat(web): the 紫微 time stack (M8.5 L6a): layers, scrubbers, 四化 arrows, live follow, 流分/流秒 rows |
| `c7741ed767cb` | `4ac60a5dca77` | feat(web): Western lab strip, sidereal time, Moon range, the person's chart settings, SVG goldens (M8.5 L5) |
| `138ab8118243` | `030afccdac56` | test(e2e): the Western lab and its frame budget against the real server (M8.5 L5) |
| `1b3cc43163bf` | `c998222fccad` | test(web): component, axes, slices and guard tests of the 紫微 stack; browser spec against the real server (M8.5 L6a) |
| `8910651dec22` | `8aece49a1461` | fix(web): a held key no longer aborts the window on its way at every press (M8.5 L5) |
| `934e23f61557` | `990ac5454689` | test(e2e): perf spec off the tracer, request concurrency counted in the page, strip and sidereal time (M8.5 L5) |
| `a9eb6f93bfee` | `8bcdc3763c5e` | docs: ADR-0095 and the status of the Western lab (M8.5 L5) |
| `ea0d7a278a57` | `13abc7dcd5f9` | feat(web): learn catalog strings for the 紫微 time stack and the last Western lab keys (M8.5 L5, L6a) |
| `dc35835f659d` | `7d9276e09bfd` | test(web): table-text goldens with the note on the sub-layers, a P1-safe name for the unit lookup, the step burst measured with long tasks (M8.5 L6a) |
| `b2360af36c0f` | `1a34397df0de` | docs: ADR-0097 and the status of the 紫微 time stack (M8.5 L6a) |
| `42a4989c8f50` | `e7c4509b3273` | docs: the L6a status records the green root check and the closed catalog item (M8.5 L6a) |
| `8b2fe6feadc6` | `8f40cea76368` | fix(core): 八字 flow reads the as-of 流日 and 流时 on the civil clock of as_of_tz, 真太阳时 stays natal only (M8.5 L6b) |
| `54d0be48087d` | `ee5a7b579ffe` | feat(web): the 八字 time stack (M8.5 L6b): layers, scrubbers from the server's spans, pillars and tables, live follow, on an unlinked route |
| `7c9d1fb2eaba` | `70c8f415555b` | test(web): unit lists against a dense scan, the state of the 八字 stack on a fake clock and server (M8.5 L6b) |
| `db16308f510e` | `625121aba87d` | test(web): the 八字 pictures and tables agree, goldens per layer and the key snapshot (M8.5 L6b) |
| `a8c25a6857b0` | `4aa47c0a6cad` | feat(web): the stretch before the first 大运 has a name in the typed twin of its scrubber (M8.5 L6b) |
| `8cd4b84c2347` | `6a7e21086d5a` | test(web): the 八字 page as a component and the stack's source guard (M8.5 L6b) |
| `c746f8d59742` | `fa343d6eac65` | test(e2e): the 八字 time stack against the real server: scrubbers, 节 and 立春 edges, late 子, live follow, axe per layer, step burst (M8.5 L6b) |
| `5309f5907801` | `029e23e3706c` | test(web): the 八字 guard spells the pattern the P1 guard scans for in pieces (M8.5 L6b) |
| `5fe7923c1829` | `bd11c1758c5e` | docs: ADR-0098 and the status of the 八字 time stack; ADR-0090 convention 4 superseded (M8.5 L6b) |
| `96de586d55df` | `cbeff6c7d266` | docs: the root check result in the 八字 time stack status (M8.5 L6b) |
| `1e7cbfc78558` | `709cd3076f0c` | docs: point ADR-0090 and the L2a status at ADR-0098 for the as-of clock change |
| `9edce4bb1021` | `87bbd27b000e` | feat(web): the learners' section shell: index, lab switcher, "Use a person's chart", Learn in the navigation (M8.5 L8a) |
| `2e8ac7f43753` | `a49943818d2b` | test(e2e): the learners' section shell and its privacy against the real server (M8.5 L8a) |
| `b465c997b749` | `bf61bdb7bf48` | feat(web): the Western lab notes when the browser and the server disagree on the zone's UTC offset (M8.5 L8a) |
| `43df2d054979` | `612386f3cf7d` | docs: ADR-0099, the status of the learners' section shell and a Learn item in TRYING-IT-OUT (M8.5 L8a) |
| `06c7d53e24d2` | `5c3ff6bc5f82` | fix(web): the Learn section's accessibility sweep, first fixes (M8.5 L8b) |
| `8d527d896ff9` | `3e1cd77b5d22` | fix(web): marked cells of the Western readout no longer widen the page (M8.5 L8b) |
| `81897b6b1b98` | `2e778ef742fe` | test(e2e): the accessibility and motion sweep of the Learn section, and specs that do not depend on the hour (M8.5 L8b) |
| `90bdda36aaac` | `c342694f0ccf` | fix(web): position only the marked cells of the Western readout (M8.5 L8b) |
| `d898bb1c9143` | `cb5b1583f70c` | docs: ADR-0100, the status of the Learn section's accessibility sweep and the manual checklist (M8.5 L8b) |
| `26ac98249b3f` | `288259094f35` | test(e2e): leave a test that sets its own clock alone; let the frozen clock run after a step (M8.5 L8b) |
| `4677e713cfaf` | `17e3dcad9785` | test(e2e): m85-privacy waits for the request it asserts instead of the network's quiet (M8.5 L8b) |
| `cd3e5f267726` | `0658b0bc27c7` | docs: the numbers of the Learn section's accessibility sweep (M8.5 L8b) |
| `ec8248dddd3a` | `26a0d73b353b` | docs: second-wave wording flags and owner questions of the Learn section (M8.5) |
| `24d66c8ff017` | `417d7a56e1a4` | docs: M8.5 is built except the slices that wait on a SPEC edit round |
| `ef51ecaa1481` | `cea46bcf6f1f` | docs: MRE contract, SPEC proposal and shared types (MRE architect) |
| `f8916a3022d8` | `dc90dea0964b` | docs: MRE contract review - waves re-cut, interfaces made coherent, repo claims corrected |
| `1c2d2c3d32a2` | `b2a7315e5451` | docs: MRE contract, U5 opens the adopt dialog (needs U7) |
| `5c155f6f4066` | `e3c1c09f1d0b` | feat(core): MRE adopt helpers and EntityBirth.reliability (MRE.5 A1) |
| `580abb919e98` | `56060c28c6a1` | feat(core): MRE route contract and server stubs (MRE.2 S1) |
| `47fa41b22417` | `523944ff4089` | feat(core): MRE contradiction finder (MRE.1 E4) |
| `b6d818b44ee9` | `2e5363636e6b` | feat(core): MRE runner chooser and unavailable reasons (MRE.2b R4) |
| `af7a5e25f712` | `95457369c12d` | feat(core): MRE variants, input hash and derive input (MRE.1 E2a) |
| `f8b8ecd8533a` | `88f8ecfcee09` | feat(web): MRE route and catalog skeleton (MRE.3 S3) |
| `30193dc30f2a` | `d602a22c9b53` | feat(core): MRE kernels - intervals and sun windows (MRE.0 K0) |
| `45f802926db0` | `99ee0ebff25c` | test(server): auth route sweep knows the MRE path parameters |
| `0a6a12fc03de` | `183e50cd384a` | feat(server): MRE case tables and migration 0012 (MRE.2 S2) |
| `463c49f644ab` | `87de2aca8213` | test(core): MRE golden synthetic people (MRE.1 E5a) |
| `cacb09176eb1` | `6eb3274d449f` | feat(core): MRE question-pack adapter and validator (MRE.4 P1) |
| `27f254a66517` | `64632315f837` | feat(server): MRE compute setting and capabilities (MRE.2b S4) |
| `0c346540bb40` | `3865432dc99a` | feat(packs): built-in rectification question pack (MRE.4 P2) |
| `8a61339f0196` | `50d35cbe8919` | feat(core): MRE kernels - civil time (MRE.0 K1) |
| `4c12f02db058` | `c641d461c507` | feat(core): MRE angle kernel (MRE.0 K3) |
| `e13cb885d418` | `f81202f7e81b` | feat(server): MRE cases - repository, autosave, undo (MRE.2 D1) |
| `6a24d36f1d81` | `6c195ec9bc30` | feat(core): MRE calendar and 起运 helpers (MRE.0 K2b) |
| `721edb5fd3eb` | `18dbaf36c4bd` | feat(core): MRE pillar segmenter (MRE.0 K2a) |
| `eb7a74b04c3a` | `00ac35398f06` | feat(server): MRE case trash, versions and summary (MRE.2 D2) |
| `5ac88b1c264c` | `65716716403b` | feat(server): MRE active pack and pack route (MRE.4 E6) |
| `7dc523271538` | `12cfa7e95c3f` | feat(server): MRE adopt with provenance and restore (MRE.5 A2) |
| `43521bd69bda` | `1aab2225c7db` | feat(server): MRE person purge detaches cases (MRE.2 D4) |
| `565b1cf617db` | `0c16d935a2a3` | feat(server): MRE cases in the mirror and backup test (MRE.2 D3) |
| `6bab5f97e844` | `213354d5be00` | feat(core): MRE hard predicates (MRE.1 E1) |
| `52485e09bf51` | `95c3493ed393` | feat(core): MRE estimate and benchmark (MRE.2b R3) |
| `24fa101d46d6` | `6466c29eb217` | feat(web): MRE case store and shared pieces (MRE.3 U0a) |
| `17e2162be7a4` | `cbac2d0d20df` | test(e2e): MRE kernel parity across browsers, bundle sizes, benchmark (MRE.0 B1) |
| `7c8306cdee6c` | `2f96927dc8fc` | chore(core): MRE contract additions after W3 |
| `2f8f0c10174f` | `2b493907fd09` | docs: MRE contract wording after W3 |
| `60bfcced734d` | `6f4a2e9067a8` | fix(core): MRE zodiac_animal follows the 农历 year (MRE.1 E1b) |
| `9034e4269fc4` | `1e3a122f8138` | test(e2e): MRE harness (MRE.3 T0) |
| `3e2c69ac2055` | `c3145b5530cf` | feat(web): MRE start screen (MRE.3 U1) |
| `e316bb048d8a` | `b995e04dee78` | feat(web): MRE compute switch in Settings (MRE.2b U8) |
| `2da92c222fbe` | `9064f5bccc29` | feat(core): MRE question selection by information gain (MRE.1 E3) |
| `f7c6cb077197` | `87519d1a3b5f` | feat(web): MRE adopt dialog and provenance on the person page (MRE.5 U7) |
| `59c3afaeac1d` | `f049ae591de7` | feat(web): MRE set-up screen (MRE.3 U2) |
| `d589575a862b` | `28d7ee5192f7` | feat(core): MRE technique tables and the soft pack (MRE.6 SO1) |
| `6fd7b4f1289e` | `541bfc2a83be` | feat(core): MRE bazi soft technique (MRE.6 SO4) |
| `d30f12a3c25a` | `2c6f78cdd176` | feat(core): MRE ziwei soft technique (MRE.6 SO3) |
| `9c4a3b3badf4` | `266e4cb81e69` | feat(core): MRE western soft techniques (MRE.6 SO2) |
| `f49e1a6299e8` | `db3f573bad4d` | feat(core): MRE derive and low-input behaviour (MRE.1 E2b) |
| `4a00345c9ced` | `28573b959d3a` | chore(core): MRE contract additions after W5 |
| `657c8afa4d9d` | `c112dc6cf1e7` | test(core): MRE golden-case properties of the hard-fact engine (MRE.1 E5b) |
| `71dd9df0dac5` | `e4d7f2075c6b` | test(e2e): MRE derive parity across browsers (MRE.2b B2) |
| `3c17ecbcf71f` | `bd2e5f5aefc7` | feat(core): MRE soft support, shifted-window control, hold-out (MRE.6 SO5) |
| `54584b69ad8c` | `f56e80510243` | feat(server): MRE server worker, jobs and estimate (MRE.2b R2a) |
| `a87ce6ad770b` | `a1752b53349e` | feat(web): MRE browser worker runner (MRE.2b R1) |
| `902a6c11e72f` | `6ffa82a23005` | chore(core): MRE contract additions after W6 |
| `4e975e4bd21b` | `df8eca5e6cde` | feat(web): MRE soft evidence panel (MRE.6 SO6) |
| `7f8a6193f05b` | `510a0e0a8101` | feat(server): MRE derive routes, quotas, estimate route (MRE.2b R2b) |
| `00564e595592` | `d3a1b9861857` | feat(web): MRE compare with chart pictures (MRE.7 C1) |
| `0723bce0b3a4` | `8e97f6ba7c02` | feat(web): MRE run store and shell (MRE.3 U0b) |
| `25f306c1c8a3` | `5db988538d86` | chore(core): MRE contract additions after W7 |
| `774b1d3f3065` | `d03783c689e6` | test(core): MRE boundary rules - isomorphic, P1, P2, P10 (MRE.1 X1) |
| `4717e5b2ff40` | `cd993d20540d` | fix(web): MRE copy without second person or predictive wording; set-up test follows the soft toggle |
| `ec6a5c866a1f` | `af9816b873d3` | docs: MRE contract wording after W7 |
| `0b3df24bbe02` | `612393a2f595` | docs: MRE DS2 status |
| `13df2af7f755` | `6e316c8288f3` | feat(web): MRE compute section in the Settings index (MRE.2b U8b) |
| `a425064713ab` | `44feeea9cece` | feat(web): MRE permanent delete of trashed cases (MRE.3 U1b) |
| `c9550dab40ee` | `39234601f382` | feat(web): MRE candidates screen (MRE.3 U5) |
| `4f5b15f9c219` | `1e0e85bfb1c6` | feat(web): MRE run panel - warning, estimate, progress, cancel (MRE.3 U3) |
| `733c2cb22b45` | `56da44d63e32` | docs: MRE U3 status |
| `de6ce1960d33` | `b71be9a335f5` | feat(web): MRE questions screen (MRE.3 U4) |
| `5a47098036fb` | `b674a43119eb` | feat(web): MRE review screen (MRE.3 U6) |
| `448bc8cc4506` | `96f704831a73` | docs: MRE U6 status |
| `e7ae833ffc27` | `590f8b2140dc` | perf(core): MRE shared segment cache for the question phase and an estimate that counts it (MRE.1 E7) |
| `ce0988f3af36` | `76f61efa89f6` | chore(core): MRE contract additions after W8 |
| `28ccb28499fa` | `a08c2c05212c` | docs: MRE status index, wording review and open questions (MRE DOC) |
| `3014fce492e9` | `f8c4e15b9f99` | test(e2e): MRE runners (MRE.2b T1b) |
| `8fa4cce75d52` | `c813c512317b` | test(e2e): MRE flow, review, resume (MRE.3 T1) |
| `9b6ecb52eb17` | `1696711ff1ad` | test(e2e): MRE adopt, privacy and accessibility (MRE.3 T2) |
| `6d2d75b794cb` | `df8bf909bca9` | test(e2e): MRE a11y runs in WebKit (MRE.3 T2) |
| `c7bc56d2bc7d` | `2a6be0eb809d` | fix(core): MRE phases test expects the base unit keys exactly |
| `db1594c6b928` | `0cbb0b5fedc5` | fix(web): MRE accessible names contain the visible text (MRE.3 F3) |
| `55d5bc946ca2` | `8dca459fbe1a` | fix(web): MRE adopt result survives a case reload (MRE.5 F1) |
| `e00ac06888a6` | `fa6fe94dce40` | fix(web): MRE compare view builds the chart flow (MRE.7 F4) |
| `517455119a42` | `f5b7381eec74` | fix(server): MRE tz-segments accepts the padded span so the whole-span search runs (MRE.2b F2) |
| `d94e8bb83370` | `72283b7bcbe0` | fix(core): MRE question budget follows the measured costs (MRE.1 F5) |
| `8a3c535415c6` | `1da51d61c67a` | chore(core): MRE contract additions after FX |
| `88a075fb7e4e` | `59cf5f59d038` | fix(server): MRE review fixes (MRE Z1) |
| `37e8bdc52c98` | `384249ebac8e` | fix(web): MRE accessibility sweep (MRE Z2) |
| `623fc02211d5` | `54ee9a366695` | fix(server): MRE server zone data padded like the browser (MRE.2b F6) |
| `4c1f5fdd90ce` | `0a79edd4e08a` | fix(web): MRE shared dialog padding and scroll region at narrow width (MRE Z2b) |
| `8c06cb67121d` | `b8e5160f48c4` | test(e2e): MRE a11y matrix after Z2b (MRE Z2b) |
| `89b2450eea81` | `6e2f5a01b708` | docs: MRE Z2b status (MRE Z2b) |
| `bfb93945a814` | `09095c76df73` | perf(core): MRE estimate retuned to measured numbers (MRE Z3) |
| `c3845507fa02` | `1b5cfdb0ad56` | docs: MRE measured numbers (MRE Z3) |
| `9e351a31511a` | `f4b112f6ee1b` | docs: MRE closing status (MRE Z4) |
| `6d090cb3468d` | `9ae5722167da` | docs: MRE closing status, check green on retry (MRE Z4) |
| `816b36eaacf5` | `7c5f9b96adde` | fix(server): MRE estimate test no longer assumes an idle machine |
| `5145c58defab` | `49c06c60c9ad` | feat(web): MRE run the soft stage after the hard stage (MRE.6 SW) |
| `176bd5fb51f6` | `103b6909fbd1` | perf(core): MRE warm benchmark so small cases run by themselves (MRE.2b EF) |
| `66501a73a363` | `3c91ba36187d` | perf(core): MRE benchmark keeps the question constants' unit, long warm-up (MRE.2b EF) |
| `0259f6fae1a2` | `edd4d0a904bf` | test(e2e): MRE specs press Run when asked (MRE.3 EF) |
| `9b68dbc84f2b` | `b17c1275ea94` | test(e2e): older specs follow the MRE packs and nav (MRE RG) |
| `fd895f0b22e3` | `0cdfd13d248c` | docs: MRE regression sweep status (MRE RG) |
| `95f21aa92cc9` | `46ea94722b23` | docs: MRE status after SW, EF and RG (MRE DOC2) |
| `14a60645ee64` | `e435fe770928` | fix(server): MRE memory-hog fixture no longer races a Maglev compile |
| `a4748dc45cdd` | `35b7b56b8370` | feat(packs): MRE one built-in pack with event questions and techniques (MRE PK) |
| `64f961bf2c11` | `bcfd368042f8` | test(e2e): method-pack counts after the pack fold (MRE PK) |
| `0d3616938135` | `6c8ed6aa1c47` | docs: MRE pack fold ADR and contract note (MRE PK) |
| `6ed830c5f1ab` | `42d95e5fc857` | feat(web): MRE ranking turns on once dated events exist (MRE.6 B2) |
| `3fb896cdaa25` | `5b44fa5dd4f4` | feat(web): MRE life events step (MRE.6 B1) |
| `afa72cd194a5` | `117cfb9a9a79` | test(e2e): MRE soft spec on the single pack (MRE.6 B2) |
| `b4a4eb361f29` | `7938e0331fc2` | feat(web): MRE candidates ordered by support with per-rule lines (MRE.6 B3) |
| `1c48b83eb7ba` | `4b5d19b4342a` | feat(core): MRE per-rule outcomes in the soft result (MRE.6 D) |
| `fde8757057dd` | `8c2eb0227b92` | feat(web): MRE exact held / not held lines per window (MRE.6 D) |
| `e91d215a059d` | `15bbd9c48082` | test(e2e): MRE support spec shows rule lines (MRE.6 D) |
| `91ab17ef106e` | `2f934a806ae9` | docs: MRE per-rule outcome status and contract note (MRE.6 D) |
| `25f2717788fb` | `1dc4ffe4d2be` | fix(web): MRE no false 'no technique can run' while the ranking switches on (MRE INT) |
| `c58fd7679b61` | `99a9fe39c320` | fix(web): MRE rule lines list the events in the pack's order (MRE INT) |
| `b1085d0cc58d` | `78968f0ea907` | test(e2e): MRE journey from ten years to windows by support (MRE INT) |
| `8730a8455019` | `7c068cf5faf0` | fix(web): MRE one zh-CN name for Life events on the Candidates note (MRE INT) |
| `d94cf3149cc5` | `42dd5c0477d4` | fix(web): MRE one zh-CN term for soft techniques on the Candidates note (MRE INT) |
| `e8063ccbe019` | `a55c154ef7ec` | docs: MRE life events first-class, integration status (MRE INT) |
| `52eb9f2b203c` | `f2cd73a5a061` | feat(packs): built-in round tarot deck read by tilt |
| `3962820e0cf9` | `22ada78b13cd` | docs: M9 Professional contract, ADR-0115, owner questions M9-1 to M9-8 |
| `ec28b161f26d` | `bea7e7dafe25` | feat(server): M9 foundation (migration 0013, field crypto, professional domain, routes, stubs) |
| `015d1da450ad` | `5c0c259f5f39` | docs: M9 slice A status lists three deviations from the contract |
| `a65c7bb45fcc` | `070999194dde` | feat(server): M9 sessions, reports, ICS and images_in_report (B2) |
| `08ca062740f5` | `010d0b4456b3` | docs: M9 contract, mirror canary covers the contact only |
| `d48cdf2b3409` | `7ed4362c229d` | feat(server): M9 clients, consent texts and consent flow (B1) |
| `07c5c65ae513` | `f5f0a353db7c` | feat(server): M9 retention, subject access, client audit and purge (B3) |
| `e946b9257922` | `eda83d4021e1` | docs: M9 owner questions M9-9 to M9-12 from the server slices |
| `a59e2ceeef39` | `33a82e2c0c00` | feat(web): M9 professional settings, disclaimers and consent texts (W2) |
| `544d57c909a8` | `62c8210e9d07` | feat(web): M9 client fields, consent flow and clients list (W1a) |
| `4f3d6804abe3` | `9a27a0dc7ff9` | feat(web): M9 report builder, print view and client lifecycle cards (W3) |
| `382be3c17543` | `988008f30553` | feat(web): M9 mount the retention banner, client audit and subject access cards |
| `00abe9926af3` | `706f91c73962` | feat(web): M9 sessions in the reading form, page and rows (W1b) |
| `9cdfcdbc2790` | `ec111b8fc459` | fix(web): M9 session refusals reopen the question step and show a gone client (W1b) |
| `a7903f461fe4` | `1700b4e51e86` | feat(web): M9 register the four professional i18n areas, merge wording notes |
| `d7fcea0134c5` | `c82e415eb100` | fix(web): M9 zh-CN disclaimer remove button names what it shows (G1) |
| `f19f50449aa4` | `6e009603dcad` | test(e2e): M9 professional journey, lifecycle and accessibility (G1) |
| `2c248aa1a481` | `916b9c886e27` | test(e2e): M9 the byte scan fails clearly if the WAL checkpoint is blocked (G1) |
| `0474072584fd` | `5e960925bcfe` | fix(web): M9 show the client audit and subject access cards only when Professional is on |
| `758d3c25fedd` | `f1a3e31a7b1d` | fix(server): M9 security review (purge scrub of other clients' text, fee precision, no offline copy of client answers) |
| `883a15283e19` | `516a7d2762a4` | feat(deploy): optional SESHATLAS_FIELD_KEY passthrough |
| `33f339ba7404` | `7d4837acff3a` | docs: M9 review question M9-13 scoped to mention-only readings, purge length note |
| `9e1a95e5486d` | `4f357dcec993` | fix(server): M9 subject export leaves another client's session data and photos out of mention-only readings (G3) |
| `43084688626d` | `686c6bcaee0d` | docs: M9 built, status index, owner questions M9-13 to M9-17 |
| `5da90d4316d8` | `53012cb245aa` | docs: MU Multi-user contract, ADR-0116, owner questions MU-1 to MU-8 |
| `5eb3546f1ec7` | `4372d0f88ec9` | fix(server): MU.0a person page and purge no longer touch another account's export rows |
| `f19de9f85fe0` | `38ddd07acb9c` | feat(scripts): MU.0a user-scope guard and route access field |
| `0dc075d29d99` | `7100b2c9c2d9` | feat(server): MU.0a triage of 134 unscoped statements, each with a specific // scope: reason |
| `3e5c33d45f43` | `92ff633211d4` | docs: MU.0 triage section in the security review and the MU.0a status file |
| `20f6fff57a8b` | `41b0bdaf80e5` | test(server): MU.0b addUser harness and the generated cross-user matrix |
| `f6d6fff8a854` | `63cc59df666a` | fix(server): MU.0 a foreign id answers the same 404 as an unknown one for records and stories |
| `31954594a750` | `8130bc8fd6a8` | feat(server): MU.1a migration 0014_mu_accounts: users, instance_settings, invites, identities |
| `820398869475` | `e80d2430673a` | feat(server): MU.1a accounts, roles, username login and instance settings |
| `bab4927736e5` | `7d136f16d9f8` | docs: MU.1a status file (accounts, roles, instance settings; what MU.1b and MU.2 rely on) |
| `cd891c3bbaf4` | `bcb9d4f2bc53` | feat(web): MU.1b username login, session role and account error codes |
| `1182b8b21bf9` | `b84bdabe92c8` | test(e2e): MU.1b login spec keeps the 390 px viewport only, no isMobile (Firefox refuses it) |
| `a3bed02644b3` | `d19b9a299253` | docs: MU.1b status file with the full check result, zh-TW wording note |
| `271d4678a41d` | `5b6464553988` | feat(server): MU.3 the session names the account id |
| `a96d8a03bbd5` | `6849dd2232e2` | feat(web): MU.2 People screen and the invite and reset screens |
| `2f1501afd37d` | `20948e14fc53` | feat(server): MU.2 invitations, reset links and the People routes |
| `0e73ff65645e` | `3a72aca4f0d7` | fix(server): MU.4 OAuth clients, requests and MCP bound to one account |
| `858300577c57` | `501c7acfd046` | feat(web): MU.3 settings split for members and per-user device storage |
| `ed6cd3c27315` | `721770edd17c` | feat(web): MU.4 consent account banner and the personal MCP switch |
| `4717729bf9a9` | `be86ba0d3398` | test(e2e): MU.4 an app nobody approved is no longer on the owner's list |
| `e1c40f728519` | `053933f5f89e` | docs: MU.4 status file and zh-CN wording for review |
| `0214071c1e22` | `87b93846c9e2` | feat(server): MU.3 pack replace guard and per-user time zones |
| `d70317e935ae` | `47c25bc52701` | fix(server): MU.2 the ten-invitation cap answers MAX_USERS_REACHED, not a code of its own |
| `e4eeecf5f576` | `e02ba16e60c6` | fix(web): MU.2 People screen keeps Invite off while ten invitations are open |
| `c5f40887c760` | `eef4704e2f02` | docs: MU.2 status file and zh-CN wording for review |
| `be6b68094b26` | `4ff53319c075` | docs: MU.3 status file |
| `2c0d99248704` | `e796dff13d50` | fix: MU sweep, MCP status never cached, account audit stamped in the member's zone, wording and owner questions merged |
| `8c262b2dc732` | `897346b0dcbf` | refactor(server): MU.5b extract the reading purge |
| `b7bfc31410a1` | `1a254b15587d` | feat(server): MU.5a per-user mirror, per-user jobs and import --as |
| `e261cf634d2a` | `c6098369878a` | feat(server): MU.5a download my data |
| `1ca7bfd4ef2e` | `6df96474ed56` | fix(server): MU.5a no username in the text a layout failure writes for every account |
| `cc65284009b8` | `10aac480e4fd` | feat(server): MU.5b account deletion, quota and disk guard |
| `9b25e293c49e` | `2b80bca542b8` | feat(cli): MU.5b seshatctl users |
| `fc20ebb39a89` | `7161afd75561` | feat(web): MU.5b account section and audit phrases |
| `0e05dcd01ac3` | `a01ba6d16ab9` | docs: MU.5b several people on one server |
| `f9f36d646aed` | `29f477a83d90` | test(e2e): MU.5b check the last-administrator refusal on the wire |
| `c3958dfb7abf` | `5cb9f321923a` | docs: MU.5b status with the final run, and the seshatctl safety note |
| `11b1c4acc07f` | `a65d3fa41538` | test(e2e): MU.6a two-user journeys and accessibility |
| `241b080aa674` | `73a65991225a` | test(e2e): MU.6a pin the answer to removing the last administrator |
| `63351d140ece` | `3fccaa0cf4c7` | fix(server): MU.6 a disabled account's calendar link stops, a replayed OAuth code shows on its owner's audit page |
| `7a22200deab5` | `522f4e3386a3` | test(server): MU.6 four more mutations of the user-scope proof |
| `589bb7a2d57c` | `09a35d604421` | test(server): MU.6 the disabled-feed test owns its world and no longer pins the old link coming back |
| `a283e75b9715` | `dc6f4c13fa60` | fix(server): MU.6 security review: two exports at a time, log redaction of the new secrets, a purge leaves another account's mirror folders alone |
| `7cffbc48d80c` | `6292ace8f70b` | test(server): MU.6 guards: purge completeness over every table, one-person with ten, the ceiling on every path, full-text scope, dedup |
| `2b6c90ed2533` | `f8f86adf3b4d` | fix(server): MU.6 deleting an account waits for a mirror export that is still writing its folder |
| `82dc3e2ec925` | `b1f7ad28ef1a` | fix(server): MU.6 Download my data streams one file at a time instead of building the whole zip in memory |
| `476148f6de8f` | `df1768823377` | fix(cli): MU.6 seshatctl users reset --passphrase-file takes the first line, as its help says |
| `334a962f01c4` | `33556af835a5` | fix(server): MU.6 a reset link asks for the administrator's passphrase; a link dies with its maker's authority; a reset or disable ends the calendar link |
| `f9bc536d3634` | `06623c9d06e7` | test(server): MU.6 timing of unknown versus wrong passphrase, races of invitations, resets, setup and the last administrator, 50 parallel logins, cookie fixation |
| `40d737f8ff12` | `3959b6afdad3` | test(server): MU.6 fts scope test: drop the unused ReadingPage import that Biome flagged |
| `42172328529c` | `ba1968806a3e` | docs: MU security review section (MU6-1 to MU6-17) and the MU.6b status with the owner questions MU-13 to MU-18 |
| `018b5ac282ab` | `5d580edb8f05` | test(server): MU.6 the throttle tests get a 60 s timeout for their sequential default-cost verifies |
| `efdaede6fe03` | `5adede341e06` | docs: MU.6b review: the MU6-1-only hunks, MU-19, the proof of the final check and the mutation run |
| `1d1603560e30` | `ac398aefb3ba` | docs: MU built, status index, owner questions MU-13 to MU-20, default of 10 and reset step-up recorded |
| `c6ba57cdb801` | `4eea85d5c4c1` | feat(server): MU.6 default SESHATLAS_MAX_USERS is 10 (ADR-0116) |
| `780f176ac5b7` | `d569b41084a8` | test(e2e): MU.6a reset needs the passphrase; one-person specs under the new default |
| `a338b1eeddd0` | `1c9abff64b95` | docs: ET entity transfer contract and the shared zip types |
| `f9fddb1c48f0` | `c7011c29edab` | docs: ET contract amended after review |
| `5d4d55679b92` | `132f2e6909ad` | refactor(core): generic zip reader beside readPackZip (ET.2) |
| `eb4ea140e28c` | `046c2a646ed2` | refactor(server): the mirror import's row writers are functions (ET.2) |
| `c3e74a3bde8d` | `82ef60e2f289` | feat(core): entity transfer import options, plan report and issue codes (ET.2) |
| `a0ac99a91cb0` | `45acde20e0be` | feat(server): ET.1 entity transfer export, related set and placeholders |
| `f95fa16d219a` | `e572348fa80b` | feat(web): the transfer related list is never kept by the service worker |
| `489f367fb07f` | `d5080f0c083b` | fix(server): transfer export refuses a zip the importer would refuse, tags and labels fit their fields |
| `27150ab1f5e6` | `ea1bc718a118` | feat(server): ET.2 entity transfer import, dry run and commit |
| `40d7ca41fd75` | `d7582de76e38` | test(server): ET.2 import tests, and the commit refuses a plan the account outran |
| `fc8bcc9b01b2` | `55aa0d20d76e` | docs: MM ideas, more methods taken from a catalogue (plan only) |
| `f88abcfa3d91` | `7053bd996dcb` | docs: MM plan, SPEC cost and sequencing sentences match the restructure |
| `e4055f177d5e` | `e41832ed8a59` | feat(web): ET.3 export for another instance dialog on the entry page |
| `325771831343` | `259e20945192` | feat(server): ET.2 ALREADY_IMPORTED, and transfer exports count in what left the system |
| `5dc2c544ea35` | `dea40785c346` | feat(web): ET.3 import dialog for entity transfer files |
| `6e053bc5d8a8` | `302813357bf6` | test(e2e): ET.3 entity transfer spec, zh-CN wording notes, dialogs forget their data on close |
| `16a239b4efe8` | `0983d8560395` | feat(core): transfer text limits tightened, sessions_excluded on the related list |
| `16e5193a91b6` | `23445d2b9379` | feat(web): ET.3 review fixes: sessions note, new issue codes, theirs warning, busy and unknown-reason wording, live summary |
| `29f053a08ba6` | `2133f9749e44` | fix(server): transfer export scrubs the prediction horizon, checks the finished text, leaves client sessions behind |
| `08aea3ae02ee` | `9378b36567b2` | fix(server): ET.2 import hardening from review (limits, one slot, P10, consent, photos, sessions) |
| `7bbd18ee2050` | `fc670892b40b` | docs: ADR-0117 entity transfer decisions and the ET status index |
| `d2887ce46418` | `35708ac47759` | docs: security review of the entity transfer server half (ET4-1 to ET4-8) |
| `934aa3fbec37` | `182d61e28de5` | docs: OPEN-QUESTIONS ET-1 to ET-11 for the entity transfer |
| `54143970dffc` | `066a938730f8` | docs: IMPLEMENTATION row for the entity transfer (ET) |
| `f6d4d5a1d2ef` | `2238764f82ee` | docs: how to move one entry to another instance or account |
| `3c0df772298d` | `6b9432643089` | docs: DEPLOY note for the entity transfer import |
| `00d2e4be5b7b` | `5f11fe580dc5` | docs: ET status index names the documentation commits |
| `5c1867f59bc4` | `d6ce06fda149` | test(e2e): a pinned round deck is not replaced; a built-in refresh re-derives orientation |
| `7f3e0a246342` | `f70a3ddb3c41` | fix(server): ET.2 smaller upload cap (64 MiB, 128 MiB inflated), IMPORT_BUSY wording, comment and docs |
| `7ef189bd0ee7` | `8ff1ea1ed4d7` | fix(server): a transfer export never exceeds the size the import accepts |
| `d11681b6307e` | `4d33efd2cbb5` | docs: MM contract for more chart methods on the entity page |
| `c9ff8904b888` | `637d26155f3c` | docs: MM contract review fixes |
| `4ce3e7ff8518` | `e4fb683cffa0` | refactor(core,server): MM.0 a chart id must be registered everywhere or the build fails |
| `851e59ab91db` | `a6970de128d1` | refactor(web): MM.0 the chart tabs, labels and picture kinds are exhaustive over the chart ids |
| `871a7af3edb0` | `c34213bf0370` | docs: MM.0 ADR-0118, status and the MM index |
| `5db8de9a0c2c` | `dabf31689ce1` | docs: MM.3a, MM.3b and MM.4a evidence steps |
| `dfd4d5000eb1` | `80fd18b38f5f` | docs: MM.4b evidence step |
| `2ef03fb733ef` | `8513e89391eb` | docs: MM rounds R-3a, R-3b, R-4a and R-4b drafted for the owner |
| `7929dab21ab4` | `b8b82b732c59` | docs: MM index refreshed, round checker saved, R-4b declination wording fixed |
| `e1460f4eec75` | `0bab379f49cc` | docs(spec): MM rounds R-0 and R-3a (the MM row, the per-system switch, the Mesoamerican provider) |
| `5a4ea4f2fd3e` | `c2139f0c55b5` | docs: MM round R-3a2 (the labels key) drafted; the round checker skips applied rounds |
| `04d8d72e1fb5` | `285947ddf0d1` | feat: MM.3a the Mesoamerican calendars, off until switched on in Settings |
| `c496affa8bc3` | `6967ebac3f20` | docs: MM.3a ADR-0119, build status, pack attribution and wording review |
| `9eadac8a8bd4` | `d0d81fa71386` | docs(spec): MM rounds R-3b, R-4a and R-4b without fixed stars |
| `bb5bf83f2470` | `d9fc630d6840` | feat: MM.3b the Hebrew date, off until switched on in Settings |
| `a3c5d0179a4b` | `9b8fb6836842` | docs: MM.3b ADR-0120, build status, round R-3b2 drafted, pack attribution and wording review |
| `b51d53885ae1` | `1c2bd280be1f` | feat: MM.4b lots, aspect patterns and declination parallels on the Western chart, off until set |
| `f3e65da069b9` | `cd1b5e5ab613` | test(e2e): the Packs page and the Charts settings count the Mesoamerican and Hebrew rows |
| `d10576b93116` | `4bd4d2863032` | docs: MM.4b ADR-0121, build status and the MM index |
| `73d65dcd34f5` | `97bec5c8d390` | feat: Tzolk'in day-sign glyphs with a built-in public-domain set and pluggable glyph sets |
| `3b4acffaba5f` | `4229dda84635` | docs: glyph sets (ADR-0122, GLYPH-SETS.md), round R-3a3 drafted, status updated |
| `c6839a294679` | `ee9335dbf52d` | feat: MM.4a Western timing view (returns, progressions, solar arc, profection), off until switched on |
| `c6707c724bbc` | `eedfba69d13c` | test(e2e): MM.4a Western timing spec and Docker smoke, the Charts settings count is 7 groups |
| `30e43971adde` | `9006581ab49d` | docs: MM.4a ADR-0123, build status, the owner review (MM index), pack docs and wording review |
| `5434c3e723eb` | `3f65dca047ac` | docs: MM.4a final gate results (clean check, full Chromium e2e) |
| `e201e8bb9739` | `650e7ff08d1d` | fix(i18n): disambiguate two zh timing terms (西方小限, 重合点) |
| `b4f6d0d5a990` | `7955685aa65d` | docs(spec): apply R-3a2, R-3a3, R-3b2 and the fixed stars of R-4b (E3b, E4b), authorised by the owner |
| `70cbd7a131a8` | `aa13e1bc00de` | feat(core): optional star function on EphemerisBackend (MM.4b fixed stars, owner-approved interface) |
| `c50d49cc9359` | `7fc863d87621` | docs: draft rounds R-4a2 (12.11 labels) and R-4b2 (12.8 star file), validated on a copy, not authorised |
| `85d9554bb5ad` | `cc9a0899c17b` | feat: MM.4b fixed stars, core, pack and Swiss star function (server wiring and web follow) |
| `7c8d4a468f07` | `7b84a951d051` | feat(server): MM.4b fixed stars wired through options, pack choices, variables and the chart gate |
| `d04176df28fb` | `4744017c6eaf` | feat(web): MM.4b fixed stars block, Settings switch and star set, star-file status line; ADR-0124 |
| `5067737d3416` | `c3af877eddb2` | docs: MM.6 Human Design evidence step, round R-6 drafted (not authorised), 15 owner questions |
| `cb80298db569` | `c2474caa3957` | test(e2e): MM.4b fixed stars spec (7 tests) and Docker smoke steps |
| `3b84aff6ff52` | `995eca6f94d8` | chore(chartviz): regenerate chart outlines for the new zh star names (pinned Noto fonts) |
| `abf3b8282db6` | `78db6c34975d` | docs: MM status: fixed stars built, amendments applied, R-4a2 and R-4b2 drafted |
| `b575677a1af3` | `4e07ee212170` | docs: correct the Lahiri mode comment and note the unsourced J2000 ayanamsa values in ADR-0051 |
| `4f00d4d73a54` | `3ca70c5e27ea` | docs: MM.5a (Vedic core) and MM.7 (Feng Shui) evidence-step status files, owner questions |
| `2500042b6acc` | `89ad784b3857` | docs: evidence steps MM.5a, MM.7, MM.3c: rounds R-5a, R-7, R-3c drafted (not authorised), chain R-6, R-5a, R-7, R-3c validated |
| `9ef00fbb7445` | `2716f46a5669` | docs(spec): apply R-6 (Human Design 12.12) and R-5a (Vedic 12.13), authorised by the owner; R-7 and R-3c authorised, applied with their builds |
| `26d7b57d0164` | `c168354517f9` | feat: MM.6 Human Design, core provider and built-in pack (ids and numbers only; server and web follow) |
| `e045f0366f1f` | `5021628b9897` | feat: MM.6 Human Design, server wiring and the web tab (ids and numbers only), Settings group, strings |
| `0f2fa3f3b139` | `f16568ee8383` | test(e2e)+docs: MM.6 Human Design spec (9 tests), Docker smoke, stale counts; ADR-0125 and the build status |
| `38c98f4f4c8d` | `6748ebc1a4ea` | docs(spec): apply R-4a2 (12.11 labels) and R-4b2 (12.8 star file), authorised by the owner |
| `7049c73aa930` | `b20090753eb0` | docs(spec): apply R-7 (Feng Shui 12.14, entity property) with schemas:sync, authorised by the owner |
| `37828741ca27` | `da507aa61524` | feat: MM.7.1 the entity property facts (facing and period) on a property: domain, migration 0016, store, mirror, transfer, form |
| `1c9288147053` | `1d431508d57d` | feat: MM.5a Vedic core provider and built-in pack (server and web follow) |
| `e09278e74cee` | `9636f4ccc4c8` | feat(server): MM.5a Vedic wired through options, pack choices, variables, the chart gate and the place gate |
| `82b8f406008a` | `50922cc79fb1` | feat(web): MM.5a Vedic tab (names and numbers, one value per cell), Settings group, strings |
| `d0a06d53681a` | `7e378c2464b3` | test(e2e)+docs: MM.5a Vedic spec (11 tests), Docker smoke, stale counts; ADR-0126 and the build status |
| `ca0cad7eb3ed` | `49350562ace0` | docs(spec): apply R-3c (numerology 12.15, gematria 12.16, name-derived rule 10.5, entity spellings) with schemas:sync |
| `443e8a63765f` | `b9f294d21a97` | docs: MM.5f square-layout design inventory (every closed list a new layout touches), 17 owner questions |
| `0e48c3072a2e` | `6e53ee476622` | docs: MM.5d Ashtakavarga and rule-held lines, evidence step and owner questions |
| `dcc45137b739` | `9b90e5dc3428` | docs: MM.5c KP evidence step (249-row derived table, draft pack), owner questions |
| `191fc3fa1325` | `a9c8753a5415` | feat: MM.7 Feng Shui core provider and built-in pack (Kua, Eight Mansions, Flying Stars, annual stars; server and web follow) |
| `ebe7e1d26690` | `881497d7b932` | feat: MM.3c.1 the entity spellings (a Latin and a Hebrew spelling): domain, migration 0017, store, mirror, transfer, redactor, form |
| `5ee0e781db42` | `c12cf5e540d2` | docs: MM.5b divisional charts evidence step; rounds R-5b, R-5c, R-5d drafted (not authorised), chain validated |
| `41287ceff111` | `0cb1f2534a79` | feat(server): MM.7 Feng Shui wired through options, pack choices, variables, the chart gate; the subject carries type and property |
| `a5b73279d9fd` | `dd779f2c1701` | feat(web): MM.7 Feng Shui tab (Kua, Flying Stars, annual stars: one number per cell), Settings group with the typed target, strings; ADR-0127 |
| `0f1104c70ea3` | `094ca0a44e27` | feat: MM.3c phase 1: numerology and gematria kernels, providers and pack parsers (not yet registered), docs |
| `d42212c7fa80` | `32e925c36662` | test(e2e)+docs: MM.7 Feng Shui spec (13 tests), Docker smoke, stale counts; the build status |
| `d8e55d2a5a55` | `283547a370fc` | feat: MM.3c numerology and gematria registered (core), built-in packs, settings groups (server and web follow) |
| `5f5bfeee954a` | `c1880d2cebd2` | feat(server): MM.3c numerology and gematria wired: spelling from the entity only, the name-derived egress rule, gate matrix, leak test |
| `1af99d07da89` | `8c61e4aa0f25` | feat(web): MM.3c numerology and gematria tabs (one number per cell, no gloss), the personal-cycles browser panel (no default date), Settings groups, strings; ADR-0128 |
| `9472476530d1` | `35b66068a6b3` | docs(spec): apply R-5b, R-5d (inside 12.13) and R-5c (KP 12.17), authorised by the owner |
| `8c67095acb0e` | `b3979f0ccf46` | feat: MM.5c phase 1: KP kernel (249-part table derived and checked), provider and pack parser (not yet registered), docs |
| `005c744fb885` | `ee240b52b4c5` | test(e2e)+docs: MM.3c numerology and gematria spec (14 tests), Docker smoke, stale counts; the build status |
| `d171538409cb` | `4b3487b351d0` | docs: MM.7 and MM.3c status tables say built |
| `7c0320f6c1cd` | `4d3eafd4e6a3` | feat: MM.5c KP registered (core): kp provider, settings group, the built-in kp-default pack (249 rows, derived and checked) |
| `3926c2a0c25f` | `de0d30907b6a` | feat: MM.5b and MM.5d phase 1: the vargas and Ashtakavarga kernels and the block-pack parser (new files, not yet wired) |
| `54b111a0838a` | `54321ccbd922` | feat(server): MM.5c KP wired through options, pack choices, variables, the chart gate and the place gate |
| `e62fa48fa04a` | `6573b813d736` | feat(web): MM.5c KP tab (tables only, one value per cell), Settings group, strings; ADR-0129 |
| `652d3835da13` | `e57df2fd7d6a` | feat: MM.5b divisional charts and MM.5d Ashtakavarga with rule-held lines wired into the Vedic provider (core and pack; server and web follow) |
| `1b6e3e58be3c` | `67fab27f69b2` | test(e2e)+docs: MM.5c KP spec (12 tests), Docker smoke, stale counts; the build status |
| `a52e549c2347` | `c09e65a59fe2` | feat(server): MM.5b and MM.5d Vedic blocks: save checks, pack choices, block variables, gate and identity tests |
| `7a92e577e647` | `e64ccba2414b` | feat(web): MM.5b and MM.5d three sections in the Vedic tab (varga table, point tables, rule-held lines), Settings rows, strings; ADR-0130 |
| `760fc698548b` | `97e5afe2e72f` | chore: Biome-format the 0016 and 0017 migration meta files; MM.5b/5d build sections and the 5f row |
| `4ca9d69e5757` | `48d9fee6d99c` | fix(server): type the locale loop of the Vedic blocks vector test |
| `a19d85ec8776` | `02aa21f94203` | fix(web): a Vedic block turned on, saved and turned off in one form session now clears; test(e2e): MM.5b and MM.5d spec (14 tests) and Docker smoke (76 checks) |
| `0d4fcaa281fc` | `9906f6fc634e` | feat: MM.5f North and South Indian square pictures, core: scene builders, strings, terms, labels, style family vedic, export kinds (server and web follow) |
| `bed2e1537c15` | `28ee50fedcbc` | feat(server): MM.5f the two Vedic picture kinds through the export route and the three gates; CHART_NEEDS_PLACE, CHART_SYSTEM_OFF; the vedic style family |
| `4cadb65138f4` | `bc62db8d38bf` | feat(web): MM.5f the Vedic tab draws North and South Indian square pictures (Picture and table), the save and print choices, the Appearance row, strings; ADR-0131 |
| `c32aca761acd` | `b5017bd98939` | test(e2e): MM.5f Vedic pictures spec (27 tests), Docker PNG, style and Vedic smokes, wording review, status Build section |
| `2d51e7b9a02b` | `6186b032e558` | test(e2e): close the page before stopping the server in the built-in deck refresh test |
| `548e1fb90e63` | `af7b4739d7d3` | docs: MM status: final gates on the quiet tree (check green, e2e 1008 passed, the known m85-perf budgets, one test race fixed) |
| `229acfcbe369` | `b0bf9c1ad0e6` | docs: diagrams for every display: evidence, proposal, 14 owner questions, the owner's answers (R-3a4 authorised, registry, guides, one family cycles) |
| `62d2e37a67b6` | `a78300b6a427` | docs(spec): MM round R-3a4 applied on the owner's named authorisation (2026-11-29): the Dreamspell count of the civil date, a trailing payload key (12.9), the renderer, egress and fixtures, the pack file (12.8) |
| `d18b25388a84` | `5013cb303e39` | feat: MM.D D-1 the Mesoamerican birth picture, core phase 1: scene builder (traditional page and the Dreamspell cross panel with typed states), Maya numerals as geometry, strings, 9 goldens (closed lists, outlines and the family cycles follow) |
| `8112cbf44c95` | `14fc6bcf1eb5` | feat: MM.D F-1 and F-2 the Feng Shui pictures, core phase 1: Eight Mansions compass and Flying Stars plate builders (south-up default, north-up option, annual typed state), strings, 14 goldens (closed lists, outlines and the family cycles follow) |
| `772b8c0c03bf` | `297cb7f7ab97` | feat: MM.D D-2a the Dreamspell kernel (kin, tone, seal, four related kins from rule rows; 25 tests), the optional dreamspell.yaml parser (14 tests); docs: the chart plugins study (CP ideas) |
| `f04de0b226fd` | `3e2bce68695d` | feat: MM.D Wave 0 the kinds registry (chartviz/kinds.ts; six old kinds migrated behind a verbatim guard test; ChartRef widened once: view or pack:<id>/<name> pattern plus optional pack), and D-2b the Dreamspell count wired (R-3a4: pack file in the hash, payload key, labels, Markdown section, prompt variable, tab table); ADR-0132, ADR-0133 |
| `d49acd5b4f3a` | `007314d095a5` | feat: MM.D Wave 1 phase 2 core: the three kinds registered (mesoamerican-birth, fengshui-mansions, fengshui-plate), strings, terms and the two built-in guides (draft), the style family cycles, the real Dreamspell payload read by the birth picture, outlines regenerated, 8 outlined goldens (server and web follow) |
| `458a0081dd35` | `32b675aff51a` | feat(server): MM.D the three picture kinds (mesoamerican-birth, fengshui-mansions, fengshui-plate) through the export route and the chart gate; the style family cycles; CHART_SYSTEM_OFF per system; 48 gate tests, two mutations caught |
| `bf7b0303aeae` | `f1a9668ac8c1` | feat: CP-2 the diagram pack engine, core only: format and validator, bindings evaluator with the v1 transform library, per-pack art budget, the local SVG converter (allowlist), three CC0 reference packs (Maya numerals, an eight-sector compass, a neutral nine-centre diagram), fuzz and golden tests; the adapter chart-diagram; ADR-0134 (proposed round R-CD1, not applied) |
| `630729dd2885` | `017c28700e68` | feat(web): MM.D the Mesoamerican birth picture (traditional page and the Dreamspell cross), the Feng Shui compass and plate (south-up default, north-up choice, natal/annual/monthly), view switches, the save and print choices, the Appearance row for cycles, guide scope names, strings |
| `dd5167779d20` | `16a68ef627c8` | fix: the Feng Shui plate draws facing and sitting on the layer degrees and the place backstop applies to the cycles family again (no exemption); the Dreamspell label reads the same in the picture, the tab and the Markdown |
| `7388341660df` | `639e7c34fa58` | test(e2e): MM.D wave 1 the three pictures (26 test runs, 52 of 52 repeated), flipped Mesoamerican, Feng Shui and Vedic family assertions, Docker PNG/style/Mesoamerican/Feng Shui/guide smokes on seshatlas:mm5g, wording review, status; fix(web): the Dreamspell grid fits a 390 px phone (the row-label minimum width no longer applies to header cells) |
| `63f590e990d3` | `0ccbc8de088b` | feat: CP-3 T1 the glyph-set upload for a person's own art (screen only): admin-only validate, install (with the acknowledgement and an audit event) and delete routes, the zip and SVG reject-list, route inventories and the cross-user recipes |
| `b9feb3b5877c` | `1b2972b04757` | feat: CP-3 core integration for diagram packs: the engine barrel, the pack-kind helpers and rows, the chart_diagrams setting, the import review (pure, with the P2 lint as warnings), the API shapes (summary, review, acknowledgement), seshatctl pack validate with goldens |
| `1418a7989e93` | `1798c4f8ca6e` | docs(spec): rounds R-CD1 (diagram packs: 6.6, 12.8, new 12.18, 5.13, 10.5) and R-CD2 (the mirror leaves out packs that are not shared: 6.1, 6.9, 12.18, 14.2, 14.3), applied on the owner's authorisation by name in chat (2026-11-30); no schema, no A.15 |
| `ded1d59518af` | `fa4bcee2f020` | feat: CP-3 server and core interface for diagram packs: the export route draws a pack:<id>/<kind> picture through the same three gates (consent, chart, place when reads_place) with the credit footer in every saved file and the record and audit pack field; GET /api/chart-diagrams, GET /api/chart-diagrams/:ref, the import review route, the acknowledgement required to import a diagram pack (audit event), chart_diagrams settings check, DIAGRAM_PACK_UNKNOWN and DIAGRAM_ACK_REQUIRED |
| `8c2c181efcb6` | `0430befd3b93` | feat(web): CP-3 the pictures of imported diagram packs on the chart page: one section per provider for the kinds a person chose, the pack's scene with a table twin, the credit line and credits always shown, density and the pack's options, save (the export dialog sends pack:<id>/<kind>) and print, the pack-unknown error strings in three languages |
| `21ba47c00d14` | `cf9f228e7536` | feat: CP-3 R-CD2 the mirror leaves out the files of a deck or a diagram pack that is not shared: a NOT-SHARED.yaml stub with the credits, shared: false in the index, the importer skips and names them, the backup keeps every pack; ADR-0135 |
| `9bbbfe57db09` | `e9804d249c21` | fix: the Feng Shui example pack's zh names use words the outlined character set holds, so its picture can be saved as outlined text in zh-CN and zh-TW; a test holds every shipped example to the set, and the outlined-refusal test uses a copy with a character outside it |
| `c93e3eb1e14e` | `61f55ff0ecc5` | feat: the diagram import review says in a typed field whether the zip is a diagram pack, so the import screen keeps the ordinary flow for a deck or a zip that does not read |
| `882fccdc4a82` | `4bab828a908a` | feat(web): CP-3 the Settings screens for diagram packs and own glyph sets: the picker of the pictures from imported packs (licence, author, the instance-wide note, a missing chosen kind kept), the import review with the credits, the responsibility sentence, the P2 warnings and the acknowledgement, the ordinary import flow untouched, and the admin upload of a glyph set (screen only) |
| `17837817caa9` | `dfd2bd59b8ee` | test(e2e): CP-3 diagram packs end to end (19 tests, 38/38 repeated): import review with the acknowledgement, the picker, the pictures per provider tab, save SVG and PNG with the credit footer, print, the gates, a switched-off pack, phone width, axe, zh-CN, the personal-use pack and the mirror stub, the glyph-set upload; Docker smoke on seshatlas:cp3; docs updated to what is built |
| `510036910042` | `3d490a617d9d` | docs(spec): rounds R-5a2 (12.13: labels.nakshatra holds all 27 names) and R-3b3 (12.10: labels.year_months and labels.sefirot), applied on the owner's authorisation by name in chat (2026-11-30); no schema |
| `13085f3a972a` | `2279a50db9d1` | feat: R-5a2 and R-3b3 in the providers: the Vedic labels.nakshatra holds all 27 names in circle order; the Hebrew labels gain year_months (12 or 13 months in calendar order) and sefirot (the seven names); the 11 recorded Vedic payloads are untouched (the test strips labels.nakshatra and compares every other byte) |
| `45d8c5dc0189` | `6ce255e92a54` | feat: MM.D wave 2 four more pictures: the Vedic dasha bar and nakshatra ring (family vedic), the numerology pinnacles and challenges timeline and the Hebrew year ring with the Omer grid (family cycles), each with a table twin, (i) tooltips from three new draft guides (vedic-glossary, numerology-glossary, hebrew-glossary), Save as SVG or PNG through the existing export route and gates, and Print |
| `0fc7628a7ddb` | `ce9c92c7fc36` | test(e2e): MM.D wave 2 the four pictures (24 tests, 48/48 repeated), flipped Hebrew and Numerology (Print link, Save), Docker smokes on seshatlas:wave2 (png 15/15, style, vedic, hebrew, numerology, guides) |
| `56518e780349` | `aea5a4bf51cb` | docs(spec): rounds R-5c2 (12.17 KP payload carries the 249-part table), R-7.2 (12.14 labels.mountain holds all 24 names) and R-3a5 (12.9 labels.day_signs and labels.haab_months), applied on the owner's authorisation by name in chat (2026-11-30); no schema |
| `ff54c12bec3e` | `382f3b32ef63` | feat: R-5c2, R-7.2 and R-3a5 in the providers: the KP payload carries its 249-part table and all 27 nakshatra and all lord names, Feng Shui labels.mountain holds all 24 names when a mountain block is computed, the Mesoamerican labels gain day_signs and haab_months; pinned key lists gain exactly the new keys; the KP withheld-place test asserts the full labels equal the no-place labels (the old 'ashvini is undefined' line cannot hold under R-5c2) |
| `918ec3deaed5` | `3ddab236720e` | feat: MM.D V-3 a Division choice on the two Vedic squares: the square is drawn for the chosen division (d1 default, d2 to d60 of the 16 divisions the payload can hold), through the registry option, the export route (422 CHART_DIVISION_NOT_HELD for a division the payload does not hold, the place rule extended), the Vedic tab select, the print address and the saved file; e2e 8/8 repeated; the web KP fixture carries the table (R-5c2) |
| `b6d7d9d78d72` | `ee3414fe62ee` | feat: MM.D wave 3 five more pictures: the Vedic Ashtakavarga points grid (option table), the KP sub-lord bars (the KP tab's first picture), the Western element-by-modality counts grid, the Feng Shui facing ring of the 24 mountains (south-up default, north-up choice) and the Mesoamerican Tzolk'in, Haab and Calendar Round wheel, each with a table twin, (i) tooltips from draft guides (the new kp-glossary and added ids), Save as SVG or PNG through the existing export route and gates, and Print |
| `edce01fa4dbe` | `031f703c5d93` | test(e2e): MM.D wave 3 the five pictures (33 tests, 66/66 repeated), flipped KP, Mesoamerican, Feng Shui and Vedic Layout assertions, Docker smokes on seshatlas:wave3 (png 23/23, kp key list per R-5c2), status doc Wave 3 entry |
| `0b325ff3b93d` | `46d21f941302` | fix: the Save dialog greys the Ashtakavarga points where the place is missing or may not leave, with its own sentence and the same fix links (it was left enabled and showed the North Indian sentence); the route refusal maps to the same sentence |
| `97dfb4efe69a` | `5115f3d6515e` | fix: a pinned Ashtakavarga box has its (i): the box group carries the term of its count (bindu or sarva), the saved file is unchanged; e2e now expects the (i) where it recorded an open point |
| `d69122f0c060` | `1462ddb61f80` | feat: MM.D screen-only sky pictures: the moon phase ring (eight octants, the marker at the phase angle, the previous and next new and full moon) and the ring of the 24 solar terms (current and next marked, the ganzhi beside it, one (i) from the existing 八字 guide), in the Calendar and sky panel of the entity and reading pages; no Save, no export, no print; the Traditional 丑 branch no longer reads 醜 in the panel; e2e 12/12 repeated |
| `c4caebf9bffc` | `d5eeae24ac35` | test: the four heavy layout sweeps of waves 2 and 3 carry an explicit 120 s timeout like their neighbours (the Haab sweep ran past 20 s under the load of a full run) |
| `038b49909f32` | `f1a0f027a339` | test(e2e): three old expectations the new work changed: animationsDone skips an animation on an element that is not rendered (the closed glyph-upload details of Settings left it waiting forever), the Western dialog opens on its picker now that the counts grid is a second picture, and the Settings index link 'Packs' is exact (a section 'Pictures from imported packs' exists) |
| `963e5793cbc2` | `be44b7087496` | feat: MM.D wave 4 core: the Human Design centres picture (human-design-centres): the nine centres on a ring of our own, the 36 channels as chords, the gate numbers at their ends; a defined centre has a second ring and a defined channel a solid line against a dashed one, same tone and width, no hue; drawn only for the standard tables of the default pack (pack ref, content hash and ids), else a typed state and 422 CHART_NOT_COMPUTABLE as for the Vedic nakshatra names; terms centre, channel, gate, defined; scene case and gate test on the export route (no place gate); web, guide and e2e follow; the owner chose the neutral ring, the conventional arrangement is not shipped |
| `4be03d244942` | `c3d7b94bfde1` | feat: MM.D wave 4 guide: the human-design-glossary built-in guide (draft, structure words only): centre, channel, gate, defined, each carried by the Human Design centres picture; en and zh-CN (zh-TW converted), CC0, a non-affiliation line, a words test with a mutation check; scope added to BUILTIN_GUIDE_SCOPES; CHART-TERMS rows none -> own |
| `4cac650a70a7` | `42848f516f6d` | feat: MM.D wave 4 web: the Human Design tab draws the centres picture (view switch Table or Picture and table, detail glyphs, labelled, full, a table twin of centres and channels, marks and keyboard, (i) tooltips from the new guide), Save as SVG or PNG and Print through the existing route; a chart of another chart-data pack than the standard one shows the builder sentence and the Save dialog greys the picture with it and asks nothing of the server; strings en and zh-CN (zh-TW generated); flips by addition only: the tab gains Print, Save and a picture |
| `3e451b9f6aa5` | `506cfd912ab0` | test+docs: MM.D wave 4 e2e (17 tests, 34/34 repeated), Docker smokes on seshatlas:wave4 (wave4, png 25/25, style, guide, human-design, diagram-pack), ADR-0136, ADR-0125 decision 7 marked reversed, style, guide and wording docs, the status entry; the one flipped e2e expectation (the Human Design tab gains Print and Save as a picture); the zh-TW golden follows the converter (九個中心) |
| `cfad57c2c64a` | `ca36f02cbc0e` | fix: the Traditional outline set drops the character 箇, which the converter no longer asks for (九個 and 兩個 now), so the outline vocabulary test is green again |
| `7273123b8763` | `24ab48583fbd` | test: the seshatctl mcp token test no longer expires with the calendar: its 30-day token, minted on the test clock (2026-10-31), ran out on 2026-11-30 against the real clock the HTTP layer checks (Token has expired); it asks for 365 days, the most the command allows. Not related to the Human Design work; found by the full run on 2026-12-01 |
| `628c33d4e387` | `9b1f85f29838` | docs: ideation note on splitting the charts into separate plugins or components (four ways, where the licence exposure sits, what a split needs, the lean); ideation only, nothing built; saved at the owner word of 2026-12-02 |
| `386ec3ac6e01` | `7121e3b3e231` | fix: the export route answers a picture that cannot be drawn with the builder own sentence, in the language of the request, for every typed state (KP table or names missing, nakshatra names missing, Feng Shui facing not stored, Mesoamerican cycles not stored, Human Design chart of another pack); the stock sentence "This chart cannot be calculated." was untrue there because the chart was calculated. Code, status 422 and schema unchanged. Owner answer of 2026-12-02. Three gate tests and one e2e assertion follow old -> new; the Feng Shui plate and the Ashtakavarga have no typed state and keep the stock sentence |
| `604aa89e206a` | `c4732ed44839` | feat(web): the Settings index opens the groups of the section on screen and marks the group being read |
| `a0423cfae5d1` | `0421142d0d75` | test(web): the open Settings index passes axe and takes a long label; the index links wrap anywhere |
| `09c033367b2a` | `aea13f6539e1` | feat(web): the Settings index is twice as wide on desktop and its groups open and close smoothly |
| `c0ae4eb4887e` | `398dff4bbf8c` | feat(web): the Settings index is 75% of its width, the sections a quarter wider, and the section and group titles stay at the top while the section scrolls |
| `f360a1aa3adf` | `7a30271df58b` | chore: Biome skips .claude, the machine-local Claude Code settings, like .mcp.json |
| `9008965aa770` | `65beae8a88f8` | docs: AGENTS.md and AGENT-RULES carry the owner's rules of 2026-12-09 and decision 31 (M11 started, PostgreSQL 19 only) |
| `b0f47b01084d` | `86d8590a0ff6` | wip: facade snapshot from main tree (untracked there, 00:58) |
| `ee85437982f9` | `a1f11fe8d184` | hand: production $client to named Db methods, async default params, PackRegistry snapshot |
| `6dbbcecf992e` | `ee10942dcae9` | codemod phase 1: terminal calls, raw calls, transactions, test $client |
| `aab86c3bb9cb` | `a2821f6cb3fb` | codemod phase 2 run 1 (open.ts swapped to the facade) |
| `5f0f2ce9a608` | `7c7e5f6a3057` | docs: M11 status index and the plan banner (approved and started 2026-12-09; PostgreSQL 19 only, kiri, text JSON, bigint, no repository modules, purge answer) |
| `311b750ae120` | `bcffada206ce` | feat(core): foldForSearch, the one search fold shared by the write and read paths (M11 search) |
| `e63b759aad25` | `3294f6a9f88b` | feat(scripts): async misuse guard catches dropped, tested and coerced promises before the M11 async conversion |
| `6dbaf29435b3` | `bbd8e54779b2` | feat(server): generated PostgreSQL twin of the Drizzle schema, its baseline migration and the drift checks (M11.1) |
| `47d75a05d710` | `1eca607bbbe3` | test(server): the consent import test awaits its first consent POST |
| `1e640f7ee8f3` | `3372ccfa5929` | fix(scripts): the async misuse guard sorts findings in code-unit order; handoff says package.json is held |
| `7541ed9e05b4` | `035a1a202e81` | chore: pnpm check runs the async misuse guard and the PostgreSQL schema drift check; scripts for the generator and the local PostgreSQL tooling (M11) |
| `9910a69060d7` | `f15a89694f81` | docs: ADR-0139 and the M11.1 handoff for the generated PostgreSQL schema; the schema-change rule covers the twin |
| `9607bed09430` | `5010ca92a3ee` | test(server): the PostgreSQL round trip proves nullable columns stay SQL NULL; drift tests get their own timeout |
| `73f25208f1b6` | `949db19f1e09` | test(server): differential test of FTS5 search against the shared fold, and the same rows on PostgreSQL 19 LIKE |
| `b22102444018` | `50f6696cf8b0` | feat(scripts): one-command local PostgreSQL 19 for the tests, and the compose override for operators |
| `0eca23ebfce5` | `fce10ba804ef` | docs: M11 status carries the performance baseline of the synchronous server and the track table |
| `6b98d4abc48b` | `92776ed21f5d` | feat(server): the async Db facade for M11 (Exec, db.tx, DbError) with its SQLite implementation |
| `d95390ec865d` | `1e02c17929aa` | test(server): the PostgreSQL proof also runs the ADR-0140 query shape, strpos for 1-2 character tokens |
| `ac05c7176902` | `a86f8d46cc5c` | docs: the PG tooling handoff notes that M11.1 needs the wrong-store boot guard for operators who already run the override |
| `fcb0d03c282d` | `d4e17307351e` | chore: git ignores deploy/secrets/, where the compose files read the session secret and the database password |
| `0c40a698e44f` | `a74c91dc2e3e` | merge origin/main (facade 6b98d4a, guard, schema twin) |
| `090fe90581da` | `89dcd02d0fc2` | codemod: imports to db/exec.js, expect rewrites, merged files |
| `d6c6439f5790` | `337a9fe02c91` | hand: judgement cases (array callbacks, caches, handler helpers, test monkeypatches) |
| `da4e5d2fe33c` | `d2fa18393bf0` | codemod phase 2 rerun |
| `5c8769c8bc1c` | `17c38b3a2f8a` | hand: ping, unique-violation predicates, CLI sqliteClient imports, strict tx env in the server test project |
| `33ad65cb8aee` | `e5b8b4a43cfc` | mark backup-reading tests sqlite-only |
| `fe0f3be94f43` | `b8b86673105f` | strip /*@m11*/ markers; P10 one-write test adapted to the facade (exactly one exec, wrapping the insert) |
| `1e7bb78fc082` | `615c454966b0` | docs: ADR-0140, the shared search fold and the PostgreSQL search contract, and the M11 search-fold handoff |
| `f26d3b0ef6f3` | `d6f8ed13ac40` | feat(server): parse the optional PostgreSQL settings into Config.database, and storageSummary (M11.1) |
| `e38290ab5d05` | `e548abba2694` | chore(deploy): the PostgreSQL compose override switches TLS off for its one internal link (a non-loopback host defaults to verify-full) |
| `70c01fa7a151` | `0baaf83261e6` | perf(core): foldWithOffsets folds each character and run once per call; ADR-0140 notes the likePattern name trap |
| `7107a1a4ae36` | `b853519b032d` | docs: M11 status records the search decisions (snippets on both backends, tag filter fold, strpos for short tokens) and the finished tracks |
| `55ad6c1817aa` | `c27ad0b580da` | feat(server): PostgreSQL migration runner under an advisory lock; the server and CLI builds ship drizzle-pg (M11.1) |
| `5eb0b52be8c2` | `762b95479202` | docs: ADR-0143 and the M11.1 handoff for the PostgreSQL migration runner and the lock keys |
| `96054ef8a861` | `0761dc38b8db` | docs: M11 status, the migration runner track is done and what the boot wiring must do with it |
| `ff1b1e774b22` | `e379aff1d802` | feat(scripts): the user-scope, mutation and portability guards accept the M11 facade, the schema split and the PostgreSQL adapters |
| `3a0da7b61d85` | `82b10a9fb010` | docs: M11 status, the guard retargets are done and what is left for the rename and the conversion patch |
| `721c11e12efe` | `12f72258bdbf` | Merge remote-tracking branch 'origin/main' into m11-async |
| `5f3739186287` | `652c644366ef` | M11.0: Biome on changed files; mutation anchors re-indented; void callbacks typed unknown |
| `8eab01c680ac` | `484902b0044d` | M11.0: cross-user rollback runs in a facade transaction (a raw SAVEPOINT now collides with BEGIN IMMEDIATE) |
| `e3a6a3cd1532` | `852ca187a62c` | M11.0: drop portability baseline entries the conversion removed; conversion handoff draft |
| `4fdd65fc0387` | `da2e8f8e830b` | feat(server): the PostgreSQL 19 driver of the Db facade (openPgDb), proved with one body of builder code on both backends |
| `69b461760f90` | `50a6e21fad73` | docs: M11 status, the facade and its PostgreSQL driver are done |
| `4bbf79366d20` | `98c3defe9861` | feat(scripts): db access guard keeps database access behind the Db/Exec facade (M11) |
| `f1c4bab245c3` | `6c3e0e7fd8de` | docs: ADR-0144 cost section gives the measured times of both guards and the file count |
| `223d191392e4` | `47a5e17bdb94` | docs: sub-agents default to Sonnet with the advisor, Opus only for difficult work (owner, 2026-12-09, after the usage limit was hit) |
| `44088e09b037` | `44e0221d4862` | Merge remote-tracking branch 'origin/main' into m11-async |
| `a3e9608e4cee` | `fbfd1cbaacba` | M11.0: escape the differential test's own PostgreSQL import for the db-access guard |
| `60b94501e6c3` | `b8eb42d9da49` | M11.0: the facade's unit tests clear the project's tx test hooks (they set their own) |
| `085156f4605d` | `9218d11a3ae7` | M11.0: derive admits one job per quota check (the check and jobs.start in one synchronous stretch); usernames test fake has row(); handoff doc |
| `6f851505cb50` | `5b05af7950df` | chore: root script db-access-guard runs the database access guard (M11) |
| `6d1418836a5a` | `3328ac2b1e9e` | docs: M11 status after the usage-limit pause (J done, L and N1 handed over, model policy) |
| `0f965d1c293d` | `ae4a77288949` | Merge remote-tracking branch 'origin/main' into m11-async |
| `df6df1e6023c` | `7a43849256cd` | M11.0: handoff final (Stage 3 not started, open items); facade tests' env opt-out comment |
| `cc04b889a538` | `f11e8e07e997` | feat(server): the backend switch: schema.sqlite.ts is the schema, a generated schema.ts picks SQLite or PostgreSQL tables (M11.1) |
| `c79f05a92a35` | `ccb38303d23a` | docs: M11 PostgreSQL 19 facts (measured behaviour, search, purge, locks, managed services) |
| `63218504124a` | `be4ebcce58f6` | docs: ADR-0146 the backend switch; ADR-0139, the PostgreSQL schema handoff and the schema-change rule follow the rename to schema.sqlite.ts |
| `19fde1228cd9` | `c67291b1e371` | feat(server): dbtool, the portable dump, the copy engine and verify of seshatctl db, proved on SQLite (M11.3) |
| `31ca3af6a86b` | `b29d24b5e074` | docs: M11 dbtool handoff, paused after stages 1 to 3 (PostgreSQL stage still to do) |
| `f7549f588368` | `cf8ff37f8b8b` | fix(server): the backend switch helper is forBackend, not pick (the P1 guard bans exported draw/shuffle/pick/random) |
| `5ebae6f53421` | `0fe3a47e4a75` | docs: M11 PostgreSQL 19 facts, checks list covers quotations that wrap across lines |
| `b32a709d2644` | `277bcae35399` | docs: M11 status at the pause (Stage 1 gate met, dbtool paused, switch and facts doc done, how to resume) |
| `bb1bbcfe5ac3` | `23eee42a210f` | docs: M11 status names the final Stage 1 branch hash and patch file |
| `565ffeae8fd0` | `f7a5a32b3dc1` | docs: M11 status records the check-then-write inventory (88 findings, 44 verified) |
| `87810ad7ff22` | `80daaa33b99e` | merge: main 565ffea into the M11.0 async conversion |
| `542ed6a4f15d` | `266e3acaa3eb` | fix(server): the SQLite adapter imports the SQLite schema, not the backend switch |
| `151b98a8e6cb` | `7a2f465f9191` | fix(server): OAuth refresh rotation and the registration cap check and write in one transaction |
| `78394c02075a` | `316478631bda` | fix(server): the last-admin check, the disabled precondition and the photo read run inside the purge transaction |
| `5369656d0c3a` | `bbc03f12a897` | fix(server): the add_interpretation cap test and its one write run in one transaction |
| `548f59b23905` | `25457f305047` | test(server): the daily derive limit holds when searches start together |
| `a840cab309b5` | `c6b4a93cb68d` | chore(guards): the db-access guard is gated in check; the informational sync patterns are gone |
| `1524f642271a` | `c19b06efbc87` | fix(server): a person's or reading's stored snapshots are replaced in one transaction |
| `dbdb1d16b405` | `8b5c3e7f0576` | fix(server): reindexReading rewrites the search row in one transaction |
| `0ce01a3ce96e` | `0749f00d36c7` | fix(server): the personal overlay PUT is one upsert, not a DELETE then an INSERT |
| `85a5b1e53e02` | `fa1ed9b1930e` | fix(server): a failure after the pack install COMMIT no longer removes the pack files |
| `31bb33737b82` | `50b5dbe49b81` | fix(server): runMirror reads the active accounts once when the layout change fails |
| `65202f0c93cb` | `19eacb8992ad` | docs: M11 Stage 3 backlog and the review notes behind it (inventory, six group reviews, claim-flow review, fix notes) |
| `bf1a1908c59b` | `e06d6feda188` | docs: M11 status after Tier 1 (the async seam is on main), the agent briefs for the next tiers |
| `d717fa3c283e` | `0c7686c8b971` | docs: M11 Tier 2 agent briefs (common method, auth, professional, entities, transfer) |
| `27693eb8f461` | `54ac2b125253` | docs: M11 Tier 2 agent briefs (readings, packs and attachments, rectify and mirror, settings and oauth) |
| `ed8fb1b86f21` | `b90b774720f8` | fix(server): a passphrase change in flight during a reset no longer takes the account back (H-H1-09, R12) |
| `27593641c063` | `635a799a391a` | fix(server): entity purge checks, plans and applies in one transaction |
| `10d268f4b735` | `ea3b5fe75abc` | fix(server): an invite or reset link dies with its maker's authority inside the claim too (H-H1-07, R4, R8) |
| `8a9c8251a740` | `3d2b5bf534f0` | fix(server): patchEntity decides from the row it reads inside its transaction |
| `343f9c199835` | `42ceffb49021` | fix(server): story edit, trash, restore and add are claims inside one transaction |
| `d40d40584318` | `8d57bcd855da` | fix(server): a session report is read and inserted in one transaction |
| `0b36334c98e8` | `b0d9686e83fc` | fix(server): a login verified against a passphrase changed meanwhile opens no session (H-H1-08, R11) |
| `20bb7850768e` | `1f703fa9b022` | fix(server): deleting a report is a claim, so a second delete is a 404 |
| `050bd24c9684` | `c8ba1a6ebb47` | fix(server): entity links and consent check and write in one transaction, stamps taken inside it |
| `91556efeb74f` | `2567fa0a8b85` | fix(server): PATCH /api/people/:id asks for the step-up on the role read inside its transaction (H-H1-15) |
| `ac457baf0a0b` | `923ec7ebc87e` | fix(server): a reset link is not issued for an account disabled or removed during the step-up (H-H1-11) |
| `f19ea9714a78` | `b5abd424ebfa` | fix(server): the subject export reads its whole subject in one transaction |
| `0fb7a0e28ceb` | `0af212a90d01` | fix(server): seshatctl users decides on the account read inside its transaction (H-H1-12, H-H1-16) |
| `3937ac547081` | `60bcdda73025` | test(server): entity claims for the case edit after the plan, trash against purge, the pseudonym counter; T2-B1 notes |
| `1ac1b0a04d89` | `c59f6fef9f5a` | fix(server): patchEntity keeps the old order of its validation errors |
| `11818440ef1b` | `9d0b9e73e0a6` | fix(server): a reading purged before its context snapshots are written gets none |
| `2a84f698a26e` | `868c8709abab` | fix(server): invite and reset accept start their session inside the claiming transaction |
| `547f87ccfa07` | `5b7b9b2cf071` | fix(server): chartsAsOf reads the cache epoch before its first await |
| `a886e1c1d6ab` | `eb8660339c32` | docs: T2-D notes (auth, people and account claim flows) |
| `381d2bffcd62` | `b95f1550654a` | docs: T2-F notes (professional reports and exports, context snapshots) |
| `0cbec96b1926` | `624fc3739f22` | fix(server): a photo upload decides its reading and the person's cap inside the insert transaction |
| `af0d46579d22` | `6b0eb067021f` | fix(server): a personal prompts edit reads, changes and writes the document in one transaction |
| `4dab75df288f` | `eccadee3dae9` | docs: T2-C2 notes (attachment quota and live check, personal prompts, pack registry) |
| `7f4266606515` | `09c38fec9fa1` | docs: M11 Tier 2 review brief |
| `5c15ad6c1302` | `846e727096e2` | fix(server): prediction and follow-up PATCH write only the fields the body carries |
| `6ef1b88e6e11` | `d37bdfb4f385` | fix(server): trash, restore and purge of a case are claims inside one transaction (H-H5-03, H-H5-07) |
| `bc597a35fdc9` | `a6b7419189d2` | fix(server): follow-up and interpretation trash and restore are one claim in one transaction |
| `15ff3ff9959d` | `684f2ff468bd` | fix(server): a case is written only after its person is checked in the same transaction (H-H5-13) |
| `d15b7c158c90` | `8d3c8dfb28d9` | fix(server): a finished search reads, compares and writes its summary in one transaction (H-H5-08) |
| `9ad47a43c789` | `1b57ebcb2f3c` | fix(server): reading purge re-checks, plans and deletes in one transaction |
| `b4e0cc839d81` | `49c62e454626` | fix(server): rederivePlacements reads its rows inside the transaction that writes from them |
| `83c5a5b08ec4` | `6dbc4d4343c1` | docs: T2-C1 notes (readings, predictions and follow-ups, interpretation trash) |
| `c565402a7099` | `f2e3c263180d` | fix(server): the mirror render reads one state of the database (H-H5-06) |
| `6c5a5adc9b9f` | `c3b7472f4ca2` | fix(server): the entity transfer commit checks what the plan read before it writes (H-H4a-07) |
| `0ad8565c8956` | `3faa9f149a73` | docs: T2-C1 notes, the patchReading probe, the final focused counts |
| `9269627e3290` | `817873a779f9` | docs: T2-C1 notes, drop an unmeasured flake rate |
| `9febc8eb4048` | `c37912f92171` | docs: T2-B2 notes (entity transfer import commit validates the plan) |
| `21df82069dfe` | `19c76f600f46` | docs: T2-E notes (case trash, purge and restore, summary settle, case entity check, mirror render) |
| `bd784e1fb217` | `020f7505a886` | test(server): the summary settle has a positive control, and a stranger cannot restore, trash or purge a trashed case |
| `27f8dcc725f3` | `20e6a8d29062` | docs: T2-E notes, the settle control, the ownership test and the measurement caveats |
| `1bf38e9c6531` | `0305d637ad28` | docs: T2-E notes, final focused run counts |
| `be4ee9f8586c` | `115a4e350fe0` | test: user-scope mutations for the case trash, restore and purge claims |
| `eeee24b003e5` | `416d15f3f0e2` | fix(server): a patch of a reading is merged on the stored reading and cannot undo a trash (H-H4b-02) |
| `1e5062147e58` | `e21b51739d6f` | fix(server): saveInstance writes only the keys it was given (A F1, H-H1-05) |
| `e5fed500a19b` | `b7c39d87ef31` | fix(server): PUT /api/settings and PATCH /api/settings/charts read and write in one transaction (A F2, H-H1-06) |
| `c8415e6d5777` | `00bf0d0fa26f` | fix(server): the follow-up POST checks its reading and prediction inside the transaction that inserts |
| `aaae85f29967` | `44b92ebc3ee1` | docs: T2-C1 notes, the reading patch and the follow-up POST are fixed flows 5 and 6 |
| `89ce2e4f1f91` | `682dd57b3fcc` | fix(server): connected-apps PATCH, revoke and DELETE read the app inside their transaction (H-H2-07..09) |
| `3d24a027aa03` | `75dc50ec6bfa` | docs: T2-C1 notes, the mcp follow-up fixtures pass and ReadingChanged passes the transaction unchanged |
| `a6c31c33b916` | `182c83ed0d65` | docs: T2-C1 notes, the commit list |
| `0c435d75ddff` | `53d44b0526f5` | fix(server): oauth requests that meet a deleted or revoked app answer what serial order gives (H-H2-03..06) |
| `fffb9f263685` | `da874071d1c4` | fix(server): the transfer plan reads a merge target's stories in a fixed order |
| `36124429b8a3` | `252f5157c93c` | fix(server): the answer of a refused upload does not wait for the cleanup of its file (T14) |
| `0c7ec13eee3c` | `7fbdc4bc219b` | fix(server): Scheduler.start() and stop() no longer race each other (A F3) |
| `ce7fa2dd10cc` | `6f87c369d6f3` | fix(server): an administrator who loses the right during their own step-up gets dispatch's answer (R1 S1) |
| `2be499fe4f71` | `227f187856d8` | docs: T2-D notes, R1 S1 (the acting administrator after the step-up) |
| `23aa184c96ee` | `783511f7343a` | test(server): the oauth claims tests no longer need the SQLite handle; recordScopeUse skips an empty scope list |
| `f143484dbebe` | `1b2da166de6a` | test(server): T5 mutual demote and disable expect dispatch's answer for the loser (R1 S1) |
| `356169933dea` | `b4cae06ccd5f` | fix(server): an entity purge reads and rewrites only the caller's own link notes (R2 S1) |
| `f254b6b974b3` | `cf97df39e439` | style: format the new mutation entries |
| `7fb360f376d9` | `70f96e21c95d` | docs: ADR-0147 check-then-write claims, the Tier 2 section of the Stage 3 backlog |
| `2d53434d5bde` | `a7a19a839141` | docs: M11 status after Tier 2 (the rest of the check-then-write flows are on main), how to resume with Tier 3 |
| `75f87c43fd11` | `23a1686d2b3c` | docs: keep the three Tier 2 review notes in the repo, say which scratch paths are not kept |
| `cb013e2dc7d1` | `79fe84191d73` | docs: M11 status names the model of each Tier 2 fixer correctly |
| `05d46253922e` | `4d94bcbcf9d3` | feat(server): createContext takes an already opened database (context: db override) |
| `d7fbc3983075` | `4ab3807c8bbb` | docs: Tier 3 briefs (common, boot wiring, PostgreSQL test project, dbtool on PostgreSQL) |
| `858182f559c2` | `f53f6b51d234` | test(server): the server-pg test project runs the portable server tests on PostgreSQL 19 |
| `e5c85946c70d` | `ff5245fc657b` | test(server): the PostgreSQL template gets stand-in search tables, SESHATLAS_TEST_LOG_LEVEL shows a 500's error |
| `37ca51c4bbc0` | `606fb37a10ae` | feat(server): the logger redacts the server secrets and serializes driver errors without their values |
| `c252c079c01a` | `db6e7c2262ed` | feat(server): the opener takes the configuration and refuses a data folder last used with PostgreSQL |
| `fc5cebe1c7c7` | `07fa9155415e` | test(dbtool): the PostgreSQL ends of the dump, the copy and verify; primary keys from pg_catalog |
| `a9f64c5553e4` | `519ca6672b08` | test(dbtool): skip the libc locale tests when the image has no en_US.utf8 |
| `8aa22c6766d7` | `9e736f262054` | fix(dbtool): refuse a PostgreSQL database that is not UTF8, and prove a text the index cannot hold stops the copy cleanly |
| `5019881e5837` | `42762ed77352` | feat(server): the opener opens PostgreSQL: waits for it, holds the one-server lock, refuses an empty database beside a SQLite journal, migrates |
| `c42c5ccd48f3` | `17b39d039518` | test(dbtool): resume through a new connection after the kill, and copy straight from one PostgreSQL to another |
| `cdc7de171dc1` | `fc3098b9bdf6` | feat(server): a busy or unreachable database is a 503 with Retry-After, in the one error boundary and in /readyz |
| `467ded028b22` | `9100c1c3ab25` | docs: Tier 3 brief for the facade transaction options (read-only, named locks) |
| `f6f732b3a4cc` | `2c4479d1c4a9` | test(server): the shared test helpers read through the async facade, so the tests that use them can run on PostgreSQL |
| `2a6ab6e41bc5` | `2446f127643a` | test(server): the test logger names the test behind each line, and the scratch-database sweep has a test |
| `7b78bf24a11e` | `bb6ff37f3edd` | docs(dbtool): the PostgreSQL evidence, the open points of ADR-0145 and the working notes of T3-L4 |
| `3d9496c7aff4` | `de21bb9c79cc` | feat(server): the server entry opens what the configuration names, exits 78 on a refused start, and shuts down in order |
| `8a8d1ff897e5` | `8777e55be95c` | test(dbtool): export and import refuse a database that is not UTF8 too; the notes list every commit |
| `cc8e2c8678a9` | `fe985547b7f5` | docs(dbtool): the working notes name the guard finding in another agent's file and list the last commits |
| `e8ac06767d76` | `cc10f4078fb4` | docs: Tier 3 review brief for the dbtool copy engine, source reader and verify |
| `cc470873132a` | `e6e904c7834d` | docs: ADR-0145 status says the dump, copy and verify are proved on PostgreSQL 19 |
| `bd97194c74b0` | `ae1325ab5af1` | test(server): the server process on SQLite and PostgreSQL 19: guards, exit codes, the lock, a stopped database, SIGTERM |
| `04bd29039a4b` | `47911bce4d1e` | test(server): the scheduler stub imports the module statically, and the process tests await a killed server |
| `4fc23b3e2b8f` | `34101cb1377f` | test(server): seshatctl's way in on SQLite and PostgreSQL; the guard (a) message names the way out for a journal with nothing in it |
| `cc16fcf368f7` | `4f42188f0003` | test(server): a 500 in a test names the SQLSTATE, the message and the server line behind it |
| `49e93bf31e91` | `836268717eee` | test(server): the outage tests need only SESHATLAS_TEST_OUTAGE_CONTAINER: the login and port come from the container |
| `6d9a02effd49` | `f01abd2f5e0a` | docs: ADR-0148 boot and storage guards, the M11 boot handoff, the compose comments say what the server reads now |
| `a4f66a47e82b` | `abff7df02d05` | feat(server): db.tx takes readOnly and lock options |
| `50abc0aff023` | `76c2b2c739da` | test(server): a database a newer build migrated starts, and the boot runs nothing on it (guard e) |
| `ff7088356078` | `fa9c52dc1cde` | docs: working notes of T3-N2 (the server and seshatctl boot on SQLite or PostgreSQL 19) |
| `2afbeac81819` | `b6193ce8ff29` | test(server): raw reads of booleans and of insertion order work on PostgreSQL, and a test of database files skips there |
| `ab24c942ea37` | `592910dd52af` | feat(server): the mirror render, the subject export and the purge preview are read-only transactions |
| `51b9fb8b51d5` | `e1400fd8c3fc` | fix(server): the last administrator holds across processes: every transaction that applies the rule takes the admins lock |
| `542669c5cd5e` | `fcd697d48c54` | fix(server): the first account is claimed once across processes: setup and the import into an empty instance take the setup lock |
| `cf7525773f9b` | `a6448cf4f6db` | fix(server): the whole PostgreSQL start waits for a refused connection; the cases that end a backend run only in a container of their own |
| `b87b4bffe65c` | `02209fa1c83c` | docs: the boot ADR and handoff say the whole start waits and where the destructive cases run; final notes of T3-N2 |
| `422ec94f727a` | `8c006315c431` | docs: ADR-0149 transaction options (readOnly and the setup and admins locks), contracts 4.5, the T3-F notes |
| `f12ddffed7f2` | `81ff2de12511` | docs: Tier 3 review brief for the boot wiring, the one-server lock and the outage boundary |
| `ebe632afa0cf` | `ecfe881c3599` | docs: the contracts say a readOnly transaction is deferred; the T3-F notes list the expression-bodied transactions too |
| `05206dee299f` | `27f3f91ddd04` | docs: Tier 3 review brief for the facade transaction options and their call sites |
| `767d6ce3cf58` | `76d97b8616e2` | test(server): the probe of the PostgreSQL triage is one SQL file in the template, and a test of tools reads audit events and exports by id |
| `563e256d0a8a` | `984d976104f3` | docs: Tier 3 brief for the boot follow-ups (MCP and OAuth outage answers, seshatctl on PostgreSQL, the empty-database guard) |
| `7a4e0df7d982` | `11a5475a1f9f` | docs: Tier 3 N2b brief without the empty-database guard (it moved to the N2 follow-up), the CLI matrix in its own file |
| `db0439605e61` | `dd6a6b3fc299` | docs: the PostgreSQL triage of the portable server suite (the work list of M11.2) and the notes of T3-N3 |
| `eca6c2188a16` | `10f7ee8ed050` | fix(dbtool): a restart never empties a finished copy, or a table somebody wrote into |
| `7d957ddf1089` | `cb4834b4cc13` | fix(dbtool): verify counts each table itself, a NULL key at a page end is refused, a key column must be NOT NULL |
| `05250b1a9b55` | `f2faa4ccf53a` | docs: the PostgreSQL triage measures the per-file database cost again and fixes a section number and the tag query lines; the notes name the package.json deviation |
| `525ec286ded8` | `a38587b7eecb` | fix(dbtool): the sequence check reads the sequence itself, so setval(max + 1, false) passes and a missing privilege is named |
| `4d5e07ace06c` | `57831ec28809` | fix(server): the lock connection stays up on its own: session settings, TCP keepalive, a heartbeat that ends a connection that does not answer (S1) |
| `7fc83089e149` | `681297a6b66b` | docs: Tier 3 brief for the PostgreSQL port of the raw SQL that is not search, and the claims tests on PostgreSQL |
| `cc6754b78947` | `c4c31703ad61` | fix(server): the PostgreSQL start waits on a DbError that is an outage, so a failure at the pool step no longer ends it at once (S2) |
| `2322c5cb9a42` | `7bd365d3bc97` | fix(dbtool): the manifest's file must be the table's own, a batch must be a positive integer, a dump line is read once and capped, verify refuses no tables |
| `6f34dbc779a4` | `d3296f84f297` | fix(server): only the server writes the storage marker, and guard (b) names the file to delete (S3) |
| `260a2f70588f` | `58b5b106fa8b` | test(server): the lock-loss tests end only the lock's own session in their scratch database and run on the shared container (S4, N11) |
| `304faac2131a` | `c0ff714b2f09` | fix(server): the boot tells a driver error from a file error or a bug, waits only on the driver's own outage texts, and waits on class 53 and 57P04/05 (N1, N2, N10) |
| `0a5aa31b058b` | `6c6305379399` | docs(dbtool): the review fixes, the limits the review found that the library does not catch, S2 left to the owner |
| `a206909f5a9b` | `a4345348ec45` | fix(server): the err serializer logs a SyntaxError by its type only and a thrown non-Error by its typeof (N3) |
| `3897c415015b` | `dc2461064685` | fix(server): a database name with an @ in it is refused: a password with an unencoded slash ends up there (N4) |
| `019485d11d60` | `cdd832fb1a72` | fix(server): createContext closes a database it opened when a later step fails (N6) |
| `954701bd3fc1` | `6041a9e63482` | docs(dbtool): say that an export is not counted by the database it reads, and that the line cap counts characters |
| `c24d1c9dfd5f` | `babc577ea08e` | test(server): mark the opener mock of context.test.ts as the exception the db-access guard asks for (N6) |
| `021e2e771513` | `d8da13d29897` | fix(dbtool): exportDump counts each table itself, so a reader that drops rows no longer gives a short dump that imports green |
| `79a13e8875f9` | `821f1d837edf` | fix(server): seshatctl does not migrate under a running server: a pending migration and a held one-server lock is a refusal that says to stop it first (N8) |
| `261209277286` | `1d9915eb11e9` | fix(server): the boot checks that the runtime login may read the tables, before the pool, and says how to grant them (N9) |
| `7cee77bea4da` | `3d11a5bee910` | docs(dbtool): the export's own count is a decision, not an open point; the ADR Status line counts 36 PostgreSQL tests |
| `3a7f04a1b836` | `32a97efce06a` | feat(server): portable JSON and substring fragments (jsonAt, jsonArrayHas, textContains); the four privacy filters use them (M11.2) |
| `5784fcc8d4a3` | `903d916da5de` | fix(server): a second SIGINT or SIGTERM exits at once instead of waiting out the 10 s timer (N12) |
| `9c8cf7c84c3a` | `31939f7c0c63` | feat(server): guard (f): a folder marked as PostgreSQL's does not start on a database without tables, naming the file to delete (exit 78, an error for seshatctl) |
| `7f0f62b15437` | `925d4eb272dc` | feat(server): the scheduler's slot lookup reads the audit log through the portable JSON fragment (M11.2) |
| `2b700e9c8599` | `4c13149b2445` | feat(server): the entity purge and the entity page read JSON columns through the portable fragments; the export-record rewrite is TypeScript (M11.2) |
| `a5a31a559d09` | `3ea096e8c857` | feat(server): the three client_id filters on interpretation authors use the portable JSON fragment (M11.2) |
| `348ba98ca89a` | `3aebe5ae7f82` | feat(server): the tag query runs on PostgreSQL: a literal substring test and a GROUP BY on the whole key (M11.2) |
| `8001b3d7ff3d` | `57c9639e4ec4` | test(server): the child-process boot tests start the real scheduler on PostgreSQL; the NO_SCHEDULER stub is gone (M11.2) |
| `abba639d5dd4` | `521489003224` | docs: ADR-0148 and the boot handoff after the review: the lock connection keeps itself alive, the marker is the server's only, guard (f), seshatctl and the runtime login's grants |
| `eda3341dfc07` | `e2c063b243b1` | docs: the scheduler no longer stops the server on PostgreSQL (M11.2 ported it): drop the stub from ADR-0148 and the boot handoff |
| `008c65405404` | `09d29b0e8a36` | docs: keep the three Tier 3 review notes (dbtool, boot, facade) in the repo |
| `d0319d5d5caa` | `5d49783e9012` | docs: the notes of T3-N2 after the review fixes: what changed per item, the proof, the counts, what was not done |
| `b2498c428160` | `7bb86b709842` | docs: the notes of T3-N2 say at which commit each count was taken, and the couplings that were checked |
| `d117e1cc2e4b` | `3c3fea10558f` | test(server): the five db.tx spies that dropped the options argument forward it |
| `019cae0210b9` | `c34b3bbbfdf6` | fix(server): a lock on a nested db.tx is refused (IN_TX): only the outermost transaction takes locks |
| `6c14bc1bd724` | `751e4bdb7233` | fix(server): a PostgreSQL lock wait ends at lock_timeout (5 s), as a retryable busy, and the gate is free again |
| `e4d19f0f81d6` | `c0069d5b0b4c` | test(server): the two-process lock tests fail when the race was never set up (a late second flow no longer passes) |
| `8a306c8e141d` | `72fb9b19041f` | test(server): the probe's stand-in functions (json_extract, json_each, instr as PostgreSQL functions) are deleted: no test needs them any more (M11.2) |
| `af2a2b4af301` | `a15ac9d667d3` | docs(server): fragments.ts says who can make a jsonb cast fail, and that it fails rather than answers NULL (M11.2) |
| `da3a422204a4` | `8f8fe22aafdd` | feat(server): /mcp and /oauth answer a busy or unreachable database with 503 and Retry-After, in their own wire forms |
| `07e25c7b632b` | `120db755089c` | fix(server): a purge's checkpoint that a reader holds back answers false, waits 100 ms not 5 s, retries in the background and warns |
| `6c9749a06702` | `e3371b483574` | feat(cli): seshatctl accepts a PostgreSQL deployment's data folder (db.sqlite or the .storage-backend marker); users and data commands share one opener |
| `21f4d825b59a` | `f6b8de3b563c` | docs: the notes of T3-F after the facade review: S1, S2, S3, N1 and N3 fixed, N2 accepted, N5 and the held-back checkpoint for the backlog |
| `dba06bafbd56` | `206041a2c201` | test(server): type pin: Db.checkpoint() answers a boolean, never void |
| `a3301dd08ec2` | `17d77c1a9def` | docs: the notes of T3-C and section 10 of the PostgreSQL triage, after the raw SQL that is not search is ported (M11.2) |
| `76b8675db17c` | `8b0dd2b55c73` | test(server): the scratch pool of the schema parity helper ignores the 57P01 that DROP DATABASE FORCE can send it |
| `20aa70a01171` | `66aba65eab5b` | docs: briefs for the review of the PostgreSQL port and for the jsonb-refused documents |
| `ac29ab1efc9d` | `8b8c5e722472` | docs: seshatctl on SQLite and PostgreSQL, command by command (works, refused, beside a server), and the notes of T3-N2b |
| `e7c7a4cf7411` | `0c3c4315d283` | docs: the CLI matrix says 'beside a server' means a server of the same build: SQLite has no counterpart of the migration refusal, and no guard covers built-in packs |
| `eb9eeae9aefe` | `1171ea868db8` | docs: the notes of T3-N2b list their commits |
| `82dc48269fe2` | `f45df679eb7e` | docs: ADR-0148 and the boot handoff say what T3-N2b did: MCP and OAuth answer an outage with 503, the CLI accepts a PostgreSQL data folder, the matrix decides which commands may run beside a server |
| `d2f46fbdc0f7` | `12cb61474bd7` | docs(deploy): the PostgreSQL compose override says what runs after Tier 3 and what does not (search, db migrate, backup) |
| `430affc128ef` | `b2690d0a11af` | fix(server): a read-only transaction that ends empties the log a reader held back, whichever process purged |
| `2f8afb594291` | `0a6e231611d6` | docs: ADR-0149, contracts and the T3-F notes say the reader empties the log it held back, and what is still left |
| `c5bc001288de` | `329875625da8` | feat(core): wellFormed(), unpaired surrogates to U+FFFD and U+0000 removed, for text that reaches a JSON document (M11) |
| `a3853ef72d12` | `a7fee50f7188` | test(server): the eight remaining db.tx spies forward the options argument |
| `92df5a9686b1` | `301b74240d96` | docs: the Stage 3 backlog after Tier 3: section 4 closed, the render item of 1c closed, section 6 lists what is open |
| `962db375c3fc` | `39f5bfa78e8a` | fix(server): an app's name is well-formed before it reaches an author document: one unpaired surrogate no longer stops every app on PostgreSQL (M11) |
| `ab34c849a8f0` | `f9427282f870` | fix(server): a mirror or an entity file cannot bring an author document that PostgreSQL's jsonb refuses (M11) |
| `a0370ae3c4bd` | `bd89b1332853` | feat(server): the dump preflight finds a JSON document that PostgreSQL's jsonb refuses: an escaped NUL or lone surrogate in a string or key (M11.3) |
| `87e73c42ee58` | `8c4a7f3334e0` | test(server): the last two db.tx spies forward the options argument (N-c) |
| `9e1d53a84249` | `8231aa957d15` | test(server): the comment of bothChecked says it is for PostgreSQL tests only (N-e) |
| `a433cc989561` | `8423f49e644a` | fix(server): lockWaitMs never loosens a tighter lock_timeout that the operator set, and is documented per lock name (N-d) |
| `5d140aba389b` | `8decd4a7fb3d` | fix(server): the PostgreSQL JSON codec cleans a string value that jsonb refuses: one person's reader label no longer fails other accounts' queries (M11) |
| `e29786dd4e89` | `04954ba85c70` | test(server): each kind of string that jsonb refuses is cleaned on its own, so a gap in the codec's detection pattern cannot hide (M11) |
| `5865b5f0b811` | `7c4eb285e619` | fix(server): close() with a checkpoint retry pending makes one last attempt that waits the handle's whole busy_timeout (N-b) |
| `911ca0a0aa4b` | `a6124e723809` | docs: ADR-0149, contracts and the T3-F notes after the second review pass: what the reader-side sweep costs, the last attempt of close(), the operator's lock_timeout (N-a, N-b, N-d) |
| `4ce4ade1e509` | `be201533f4bd` | fix(server): the entity pages read the entity owner's readings only: another account's reader that jsonb refuses no longer fails them on PostgreSQL (M11) |
| `e8c1bb3d4a5c` | `dee15e19a7c6` | docs(server): the codec's limit on object keys is written as a shortcut, and says the keys were not audited column by column (M11) |
| `3bcc92cd4ea1` | `ad0414d95ce7` | fix(server): a NUL in the tag or card search text no longer fails the tag count on PostgreSQL (M11) |
| `dbb6e96749d3` | `aa0a90665f36` | docs: T3-K notes: the entity pages read the owner's readings only, the NUL in the tag fold, the mutations and what is left |
| `b7357f91163e` | `bec66cf6dab2` | docs: the T3-J notes: JSON documents that PostgreSQL's jsonb refuses, the helper, the preflight and the codec, with the evidence and what is left |
| `cc050ba9bfd7` | `e2ef0cc02825` | docs: the T3-J notes name the other tests run against the codec, the schema-sync check, the scratch databases, and what the person can mend of a poisoned row |
| `145c2fb42411` | `db22ff1b814f` | docs: the header of db/fragments.ts and the schema handoff say which columns can hold a string that jsonb refuses and what keeps it out of the queries |
| `c2ba4c1be6b0` | `6ba4748e6881` | docs: keep the last two Tier 3 review notes, fix the stale boot-pg-lock citations, list collation, duplicate keys and legacy rows as open (M11) |
| `de3dc1f408de` | `31b6dc4c3daf` | test: the Docker image boots on PostgreSQL 19: refusals, restart, outage, the lock taken again (M11) |
| `df1f8d1c3ac6` | `d2495bc9e473` | docs: M11 status after Tier 3, and the finding of the Docker smoke: nothing that writes to the search index can be saved on a real PostgreSQL database yet |
| `f51a48260d1e` | `ba28a067988d` | docs: how much of the server-pg suite waits for the real search tables: 136 of 240 files fail without the stand-ins (M11) |
| `24da079c140c` | `7745fa28046c` | docs: M11 status: the outage tests ran against a container of their own, the size of Tier 3 is approximate (M11) |
| `4e4ef08fee2f` | `aba83ac5d4d6` | docs: Tier 4 briefs: the PostgreSQL search tables, seshatctl db, backup through the dump, TLS and roles, leak tests, the facade items, the Storage block, a differential smoke |
| `fcfb1e466efa` | `3ce29e66c7f3` | docs: Tier 4 brief for the input rule (NUL and unpaired surrogates), after the owner's decision |
| `24504bc11f15` | `82c5b7bdc355` | docs: Tier 4 briefs for the readings and entities sides of PostgreSQL search |
| `730d9a33d515` | `116c166489a5` | docs: Tier 4 briefs for the purge rewrite on PostgreSQL (REPACK) and the CI and Playwright smoke on PostgreSQL |
| `8c17cec21a9f` | `ef737374ffc6` | docs: Tier 4 common brief: the ADR numbers of H4 and H5, more tracks than eight |
| `90325e22baa0` | `f8646786aa7d` | docs: Tier 4 orchestrator log: the calls made while the tracks run |
| `0e2da4dfeec1` | `8e40be499716` | docs: POSTGRES.md, the operator guide: all the headings, for the tracks that fill them (M11) |
| `866fbd28c629` | `a2192eb37d89` | feat: the PostgreSQL search tables: readings_search, entities_search and pg_trgm in drizzle-pg/0001_search, a PostgreSQL-only migration (M11) |
| `351eb2607e18` | `3be5d035e1a0` | docs: the Docker smoke scripts name kiri, not OrbStack, as the runtime they need (comments only) |
| `2372b76f12c4` | `0db8363eff0d` | test: the differential smoke: one image booted on SQLite and on PostgreSQL 19, the same 40 requests, answers compared (M11.5) |
| `cecce824e97d` | `860de9e7d3e6` | test: the differential smoke: two self-check assertions on the note's text, so that two mutations no longer survive (M11.5) |
| `b7411da7c459` | `10cebd4d9f3c` | docs: the differential smoke: how to run it, what it normalises, the known differences, and today's result: 500 on every save and search on PostgreSQL (M11.5) |
| `a48d53f203b5` | `2c148b7c1080` | fix(server): the logger hides the HMAC key, the setup code and the migration login's password wherever a config or a context is logged (M11.4) |
| `d72b95bd300b` | `4158c0f84be4` | docs: proposal for the SPEC and README wording about PostgreSQL (M11) |
| `a2411e88d532` | `de93734bde75` | docs: the differential smoke: the full 40-row table of today's result, the baseline to compare the rerun after S1 with (M11.5) |
| `3b63bf445d73` | `9b21b4045197` | fix(server): mapPgError hands on a SyntaxError (a stored JSON text that will not parse) without V8's message, which quotes the text (M11.4) |
| `955fe82732dd` | `23fab483429e` | docs: the search wording of the SPEC and README proposal follows ADR-0150: no ranking claim, the trigram index (M11) |
| `a4eafd06c4ec` | `4c94360b1944` | feat(dbtool): --clean, a copy that mends what PostgreSQL would refuse, on the copy only (M11) |
| `7f48137c4933` | `0fd19e8e7cdd` | test(e2e): a Playwright smoke on PostgreSQL: every server on a database of its own, a short list of specs, pg-smoke (M11.5) |
| `80da7c0a2523` | `6850834a593a` | ci: check-pg runs the server-pg suite on PostgreSQL 19, e2e-pg runs the Playwright smoke on it (M11.5) |
| `6c5c2e3ff3f9` | `e419aa585997` | feat(server): GET /api/settings/storage, where the diary is stored, for an administrator, and the engine on the session (M11.4) |
| `423b3da9e561` | `579c3e131246` | test(server): the purge lists: which tables a purge of a reading, an entity, an account and a case rewrites, and a drift test that fails with what to do (M11.5) |
| `2fc8b040fe52` | `ebd42df8a5d5` | feat: a third transaction lock, room, for SESHATLAS_MAX_USERS across two processes (M11.4) |
| `577cc2878a11` | `524359d17cf4` | test(e2e): the annotation of the two waiting pg-smoke tests is not of type fixme, which would keep them skipped once un-fixmed (M11.5) |
| `9a98e6b3fc7f` | `2fceed0c971c` | feat: the room flows take the room lock: invitations, enabling an account, import --as (M11.4) |
| `0eb37357c3b0` | `3204e99698e4` | feat(web): the admin Settings Storage block, and what a delete leaves behind on PostgreSQL in the three purge dialogs (M11.4, M11.5) |
| `703de203c3cf` | `f1f4a31de695` | test(server): what PostgreSQL itself says about a duplicate, a missing value, a bad cast and a trigger's RAISE reaches no error, log line or Problem (M11.4) |
| `9b4dbd7af957` | `b5503b27ff1a` | feat(server): the PostgreSQL boot refuses a database that is not UTF8 or not in byte order, warns when pg_trgm reads no Chinese, and checks every table's grants (M11.4) |
| `dad7615cfb72` | `95a42a5649d1` | feat: a backup on PostgreSQL is the portable dump of one read-only snapshot, with a manifest of every member (M11, ADR-0152) |
| `103ee42a345f` | `8dec291a91ed` | docs: T4-E1 notes: what exactly of S1 was on the branch, and the final run (M11.5) |
| `770297d88d1f` | `243f5046747a` | fix: bootAccounts names legacy accounts under the setup lock, so two processes do not name them twice (M11.4) |
| `af0045424a02` | `6487c6ff79fb` | feat: backup verify reads an archive against its manifest and proves a restore into a scratch SQLite file or PostgreSQL database (M11, ADR-0152) |
| `98e9f97a945b` | `c9f576fe8aa7` | feat: the server library exports verifyBackup and renderVerdict for seshatctl backup verify (M11, ADR-0152) |
| `5c3d96ba25a8` | `e3938b760b9a` | docs: T4-E1 notes: the list of commits (M11.5) |
| `0276229a4b25` | `e892307bcc12` | feat(server): SESHATLAS_DATABASE_SSL is off, require or verify-full; a TLS mode never falls back to plain (M11.4, ADR-0153) |
| `142f272a8901` | `d4ffcecf223b` | feat: the search adapter on PostgreSQL: index, replace, drop and query readings_search and entities_search; the write paths call it, the stand-in tables are gone (M11) |
| `aa38650411a9` | `76a936a824ce` | feat(dbtool): the engine behind seshatctl db: ends, checks, backup first, the four commands (M11.3) |
| `b08c5529d6ad` | `2e414dc3c65f` | feat(core): wellFormedDeep, the walk of the input rule: every string and every key of a parsed body, in place, named fields kept (M11.4) |
| `c43205034600` | `d0aa6dc990ae` | test(server): a driver error carrying the person's text, injected under a running server, shows in no answer, header or log line, in the Problem, JSON-RPC and OAuth forms (M11.4) |
| `f6beb5f7f2e1` | `25513bfa9ed4` | feat(server): the input rule at the request boundary: a JSON body and a multipart text are cleaned once parsed, credentials are not (ADR-0156, M11.4) |
| `507a9761b03a` | `ce4239d8f274` | docs: ADR-0150, the PostgreSQL search tables and adapter as built; m11-search-pg.md (how it reads, rebuildSearch, how to measure); the notes of track S1 (M11) |
| `c65b8483099f` | `4e462635d7a2` | docs: Tier 4 briefs for the query side and the entities side of PostgreSQL search, after S1's milestone |
| `46fd71279ea1` | `30898897e12d` | feat: a problem code of its own for a COMMIT whose outcome is unknown, OUTCOME_UNKNOWN (M11.4) |
| `c951c7e85ad6` | `2d60e9617d49` | feat(deploy): the bundled PostgreSQL runs the app as a role that cannot change the schema; an owner role migrates (M11.4, ADR-0153) |
| `43c49cc7bb8e` | `9aea0b9e1ad9` | docs: Tier 4 orchestrator log: stopped at the owner's word, what is committed and what is not, the resume order |
| `21a0197fa16a` | `2c7563ff5955` | test: the write paths keep the search index in step on both backends: only live interpretation text (P10), nothing of a purged reading or person (M11) |
| `3da243bc58e1` | `bb8353be8886` | docs: ADR-0150 and the S1 notes after the resume: pg_trgm checked on the official image only, the write-path test, the facade and boot tests on two migrations, the anchors (M11) |
| `0e3d52edbec1` | `dd6ff5ca6d8b` | test: the perf test runs on both backends through the Db facade: SESHATLAS_PERF=1 seeds 10,000 readings on PostgreSQL too (M11.2) |
| `a1196c2eefee` | `4d76c045a97f` | feat: a connection lost at COMMIT is outcome_unknown, answered 503 OUTCOME_UNKNOWN without Retry-After (M11.4) |
| `27226d621fa4` | `f33bb831c114` | fix: a session revocation and its audit row are one transaction (M11.4) |
| `a8364adaa1c3` | `73b8cb88e877` | test: the one-person comparison masks the scratch database's name, and the admin routes are 19 since GET /api/settings/storage (M11) |
| `2b37a981e126` | `c82c137b2c7f` | fix: a consent text and an annotation change are written with their audit row in one transaction (M11.4) |
| `e6107da2827a` | `980ba6b48ee4` | feat(server): a snippet marks what the fold matched, on both backends: cafe marks Café, ss marks ß (M11.2, ADR-0140 decision 8) |
| `2b11ce0afd59` | `21584332bafd` | docs: ADR-0155, the room lock, account naming at boot, OUTCOME_UNKNOWN and the audit rows; contract section 5; the H2 notes (M11.4) |
| `8d7e4bdd1507` | `681e1897b3e7` | docs: ADR-0155 and the H2 notes say what was not run red and which flows have no two-process test; the final runs (M11.4) |
| `e89bb7671d34` | `b1cce83647e1` | feat(server): readings search on PostgreSQL ranks by searchScore, computed in TypeScript over the candidates, with an offset cursor on a total order (M11.2, ADR-0140 decision 7) |
| `f45dc86d973d` | `1068f8d25428` | test: one helper reads the running backend's search tables, and the transfer dump covers both indexes on both backends (M11.2) |
| `a526e6ce65fa` | `35c1de3a4ef1` | test: every path that writes an entity or a person reaches the search index on SQLite and PostgreSQL (M11.2) |
| `78e20924d8e3` | `2b45b5633896` | feat(server): the tag filter of global search folds with foldForSearch on both sides: café is found by cafe, no server locale, no NUL (M11.2, ADR-0140 decision 12) |
| `cdec59ebf8b1` | `671a59e7cd4f` | feat(server): search_readings under redaction checks the words against the redacted text folded as search folds, with foldTokens (M11.2, ADR-0140 decision 12) |
| `1341bce4e937` | `4f20818fcf73` | test: the P10 test runs on PostgreSQL too, and a waiting item of a reading stays out of the index when another is accepted (M11.2) |
| `5a931ade975b` | `81686782f3bc` | test(server): T10 on PostgreSQL asserts the order is the account's own: the same with no other rows and with the other account writing either word (M11.2) |
| `9bb402bde54d` | `80d192552b2e` | test(server): the index row of a reading is read from the index: written, kept through a trash, re-indexed by an interpretation, dropped by a purge, nothing stale left (M11.2) |
| `a6bb35501f4d` | `420912ae405d` | test(server): the relevance perf test also times /api/search, the list plus the card hits and the tag counts (M11.2) |
| `1cbf2a13d3c0` | `7ca62f898bc6` | feat(core): extractTrailer cleans what the escapes of a trailer spell: the parsed value and every error text (ADR-0156, M11.4) |
| `801d3b2252d2` | `3133fab12ad0` | test: the bad-spelling case uses U+0001, since the input rule drops a U+0000 before the spelling rule sees it (M11.4, ADR-0156) |
| `a25e166932a4` | `43d99274db76` | docs: S2 notes: readings search on PostgreSQL ranks in TypeScript, p95 under the bar on the 10,000-reading seed, the long-document cost is the owner's call (M11.2) |
| `39dc9079dee8` | `91c5b08d733d` | docs: T4-S3 notes: the entity side of search on PostgreSQL, what was proved, mutated and left (M11.2) |
| `79f6fb32ff63` | `0926e0201965` | docs: S2 notes: p50 and p95 per class of query with and without a filter, the load wording, the two test runs labelled by when they ran (M11.2) |
| `7bba403af294` | `9e8cbf908ac8` | feat(server): the input rule also covers a path parameter and a query string, the feed token excepted (ADR-0156, M11.4) |
| `b2759d00fddb` | `3c2af12a6f6f` | feat(dbtool): the search index of the target is rebuilt by the app's rebuildSearch, and the result says how many rows it covered (M11.3) |
| `bfca3fff6310` | `25e1a5c25724` | feat(server): the input rule on /mcp and /oauth: the JSON-RPC bytes, the forms, the Basic user and the authorize query are cleaned, the credentials are not (ADR-0156, M11.4); also carries H2's OUTCOME_UNKNOWN hunks |
| `5dd2b804078e` | `e8fd7f4bec6c` | feat(web): OUTCOME_UNKNOWN has a sentence of its own, and a chart export whose record may exist never says that nothing was saved (M11.4) |
| `0fb4e9085c24` | `1de4027bdc6c` | feat(cli): seshatctl db export, import, verify and migrate, in both directions (M11.3) |
| `8e28c71cc19b` | `08b69e36be60` | docs: T4-H3 notes: the Storage route and block, the purge wording on PostgreSQL, OUTCOME_UNKNOWN on the web, what was found and what was not checked (M11.4, M11.5) |
| `e8b80e72f93b` | `ed3b0e8f6f8c` | docs: ADR-0156, the input rule: U+0000 and unpaired surrogates are cleaned where a person saves text, credentials are not; H4 notes with the evidence on SQLite and PostgreSQL (M11.4) |
| `e998ec0cc70c` | `1ff6aaa6b8b5` | docs: H4 notes: the PostgreSQL red-before count is an upper bound (the mock also switched off the ADR-0139 codec, which cleaned 3 of the 21 already), the timing of the SQLite run, the sqlite-only files of the PostgreSQL survey (M11.4) |
| `5f723a43d8a0` | `10e6f0a9bd9b` | test(dbtool): the engine behind seshatctl db on SQLite folders and dumps: export, import, verify, the checks before a write, no value in a message (M11.3) |
| `706af38f33dc` | `b2350ae83bd6` | fix: a backup that fails in an outage is BACKUP_FAILED even when the audit row of the failure cannot be written (M11.4) |
| `5d4c3c187504` | `6241718404e1` | feat(cli): seshatctl backup verify, and backup works on a PostgreSQL deployment, with tests on both (M11.3, ADR-0152) |
| `764c3cffa202` | `adea55340955` | test(dbtool): seshatctl db on PostgreSQL 19: the backup first, the one-server lock, the app's own search rebuild, the way back, the refusals; an unfinished copy is refused before the backup (M11.3) |
| `51f35ea7e616` | `f7d539a32816` | feat(server): rewriteAfterPurge: a plain REPACK of the touched tables after a purge on PostgreSQL, held back by an older snapshot, with a lock wait and a retry chain (M11.5) |
| `5fe84a721a67` | `0ee663f2bf38` | feat(server): every purge ends in the rewrite of the tables it touched on PostgreSQL: checkpointWal takes the kind of the purge (M11.5) |
| `de800e980e88` | `17537f6d16ec` | docs: ADR-0152 and m11-backup.md: the dump of one read-only snapshot, the manifest, backup verify, restoring by hand; the C2 notes (M11.3) |
| `da06147a3552` | `6aeffb7620ec` | test(cli): the by-hand restore of a PostgreSQL archive: extract, copy the files, db import of dump/, the rows and the sessions are back (M11.3, ADR-0152) |
| `6fc03f18d971` | `8f649d5d0a16` | docs: C2 notes: the test commit in the table, the four commits that carry the configured identity and why (M11.3) |
| `03ac7d9d9d7e` | `5c986d98de16` | test(cli): seshatctl db as real processes, with the standing SQLite -> dump -> PostgreSQL -> dump -> SQLite round trip and one test per refusal; a new target's locale is judged before its tables are made (M11.3) |
| `36ec3c9e7508` | `490a8d904d7e` | feat(dbtool): an import says when the dump held login sessions that were not loaded (M11.3) |
| `347bc0c52546` | `f6a45bcb294f` | feat(deploy): the runtime role has MAINTAIN, so the purge's REPACK can rewrite a table it did not make; ADR-0153, README rows (M11.4, M11.5) |
| `c2e007bd9e65` | `d3d085cb720d` | docs: POSTGRES.md: setup, secrets, TLS, roles and what is not supported (M11.4, ADR-0153) |
| `f80a62d879ef` | `cb3465d387cc` | docs: T4-H1a notes: TLS modes, the roles, the compose override, the evidence and what was not checked (M11.4) |
| `d6739447cf06` | `38fa3611874a` | feat(dbtool): a migration refuses a SQLite journal in a folder that a server last ran on PostgreSQL: it is an older copy (M11.3) |
| `e53a78335219` | `69edea729e4e` | docs: ADR-0151 seshatctl db, the CLI matrix rows and section 6, and the dbtool status after the CLI (M11.3) |
| `04e98fad3912` | `9c7f9f60f16c` | docs: T4-C1 notes: seshatctl db, what was built, proved, found and left (M11.3) |
| `7664ac5372ac` | `5d401af03a8a` | test: a runtime-only start cannot apply a pending migration and says which login to give; the compose header and the guide say MAINTAIN; SESHATLAS_TEST_TLS_PORT (M11.4, ADR-0153) |
| `5dd4e3bec43f` | `5093bf3684dd` | test(server): the purge rewrite through the real routes: a reading and an account searched byte by byte before and after, what the planner statistics keep, a role without MAINTAIN, the cost on 10,000 readings (M11.5) |
| `0d13c2d8b2f6` | `97f8d8ba5abf` | test: an older or an empty PostgreSQL database is refused by the real binary, and the docs say exactly what is process-tested (M11.3) |
| `df448d46dfcf` | `ff427a713a6e` | docs: ADR-0157 purge on PostgreSQL (plain REPACK after the delete, the held-back path, MAINTAIN, what is not erased) and the T4-H5 notes (M11.5) |
| `6451b6653bf6` | `5b311dc18a85` | docs: T4-C1 notes: the PostgreSQL re-run command takes its URL from the clone root, where pg:url exists (M11.3) |
| `ee6f22e72c51` | `e820c590ff34` | feat(boot): a warning when the login may not rewrite what a purge touches (MAINTAIN), and the start waits on a COMMIT whose reply was lost (M11.4, ADR-0154) |
| `8dd86ab51e72` | `61afcc77db51` | test(server): a snapshot of another role holds the rewrite back; the ADR says what the snapshot bound can and cannot tell, the notes record the 45 further PostgreSQL test files and the CLI process tests that reach a purge (M11.5) |
| `d69ba0799a2a` | `2bdea1b66d3c` | feat(web): the purge note names the planner statistics, and deleting an account says the same as the other three purge dialogs on PostgreSQL (M11.5) |
| `8d2e2ed6a85c` | `7470268c6c68` | docs: T4-H3 notes: the planner-statistics line, the account dialog, the comparison with ADR-0157 decision 9, the second task's runs (M11.5) |
| `e62de36f7f5c` | `2624b5a3af90` | docs: Tier 4 briefs for the five independent reviews (search, input rule, moving and backing up, locks and boot, the purge rewrite) |
| `732cfa4ef53a` | `1364491796cc` | docs: ADR-0154 what a log or an error may carry on PostgreSQL and what the boot checks, the boot guide, the ADR-0148 pointer and the T4-H1b notes (M11.4) |
| `2f755d05542e` | `c86e38efe63a` | docs: ADR-0154: why the codeless migration retry is narrow (the migration login has connected three times before the runner, so a refused login or TLS ended the start already) (M11.4) |
| `63661ddfd7f2` | `9adf8bb66695` | docs: T4-H1b notes: the commit list |
| `e2367404e4aa` | `65263875b887` | test(e2e): the Storage block and the purge confirmation are real pg-smoke tests; check-pg gives the purge byte tests their container; the CI time is estimated (M11.5) |
| `2d0302e862da` | `a5fa8a1b395b` | docs: T4-R1 review notes: search on PostgreSQL (P7, P10, fold, index consistency, relevance, EXPLAIN) |
| `ce8249c31d66` | `02e91bc0f81b` | docs: T4 review R2: the input rule and credentials (H4) |
| `13f0db62ec89` | `f9a4c9e09e08` | fix(server): a global search text that folds to nothing finds no card and no tag, as it did before the fold (a lone combining mark, a zero-width space) (M11.2) |
| `85be85665b2a` | `ae0f012cfd89` | docs: Tier 4 orchestrator log: the resume, reviews R1 and R2 and who fixes what, the questions still owed to the owner (M11) |
| `7b6b12fc54a4` | `545260d4437f` | docs: T4-R5 review of the purge rewrite on PostgreSQL: the snapshot check misses an autovacuum ANALYZE, the dialog promises a rewrite the code may never run (M11.5) |
| `83c4a62c67ed` | `7fa8aecf4fdd` | fix(server): a readings list cursor whose id holds U+0000 is the 400 of any foreign cursor, not a 500 on PostgreSQL (M11.2) |
| `62c5feec8e6b` | `4bb415b3fdf6` | fix(server): the snippet window steps out of a surrogate pair, so an excerpt never starts or ends on half a character (M11.2) |
| `f78f19ca7c55` | `e2c311808a7e` | test(server): the snippet surrogate tests look for a lone surrogate with a regex, since the project's TypeScript library has no isWellFormed (M11.2) |
| `8aa18eb70e72` | `dfbb820d24e9` | ci: the two PostgreSQL jobs use the current majors of checkout, setup-node and upload-artifact (v7), looked up on 2026-12-11; the owner's older jobs stay on v4 (M11.5) |
| `15b521f1475d` | `a56eea1ec560` | docs(server): the relevance cursor claims no repeat or skip only while nothing changes, and the PostgreSQL erase of a purge is the rewrite, not the DELETE (M11.2) |
| `9233baa21add` | `22d56147d3cb` | docs: the brief for the Tier 4 documentation track and the stale-statements guide it works from (M11) |
| `928feadbfe19` | `f845b4028227` | docs: the brief for the Tier 4 Docker smoke on PostgreSQL (roles, search, restart, outage, backup, purge) (M11) |
| `887d58e7eb55` | `44c82ca3fcc6` | fix(server): a list cursor whose key holds a NUL is refused with the 400 the decoder already has, on both backends (ADR-0156 after review R2, M11.4) |
| `dd9b15ace437` | `63449491f6a1` | fix(server): the entity-transfer import cleans what the zip and the options field hold: no NUL, no unpaired surrogate (ADR-0156 after review R2, M11.4) |
| `b9e941a5a37f` | `48172861ca00` | fix(mcp): the id of a resource address is cleaned after it is decoded: seshatlas://entities/<id>%00 is the entity, not a 500 on PostgreSQL (ADR-0156 after review R2, M11.4) |
| `15800410cf5f` | `b10f2c6a460c` | test(server): the credential drift test walks the whole schema of a body and fails on a secret-looking name below the top level (ADR-0156 after review R2, M11.4) |
| `280dd9865a5b` | `b2106b12b4c2` | fix(server): the check for an older snapshot no longer skips a session with no user name: a running autovacuum ANALYZE holds one, and the rewrite copied the deleted rows (review R5 B1, M11.5) |
| `e6323083ef35` | `3f9f4a6457ed` | fix(web): the PostgreSQL purge note says when the rewrite waits or does not run and what a restart forgets; the backups it names include those still being written (review R5 B2 N2, M11.5) |
| `bb2db97e4f89` | `32f0cb3aa684` | feat(server): the PostgreSQL relevance order scores the newest 2,000 matches, counted after every filter: one constant chosen by measurement, p95 112 ms at 16.7 KB per document instead of 349 (M11.2, review R1) |
| `c7068c0940a4` | `38814aa72d0f` | fix(server): a rewrite that cannot succeed is not retried: a time limit of the database (57014) and a full disk (53100) end it like a missing privilege, with a warning that names the setting or the space (review R5 S2, M11.5) |
| `4f40f2157ef9` | `d9d2f5533311` | docs: ADR-0150 decision 12 (the query side and the relevance cap), the stale erase and relevance claims corrected, the handoff and the S2 notes with the measurements (M11.2) |
| `01e974573147` | `989b204b6377` | test(server): a trigger on every table records each write of a purge and the kind's list must name it: the drift test's twin for writers outside its six files (review R5 S3, M11.5) |
| `4d3c15f776d6` | `ed2f5e7d55fd` | fix(server): the mirror import cleans what the files hold: no NUL, no unpaired surrogate reaches a table (ADR-0156 after review R2, M11.4) |
| `4360fdc92968` | `c4d80c549712` | fix(core): a pack is cleaned where it is parsed: the loaded form and the stored manifest hold no NUL and no unpaired surrogate (ADR-0156 after review R2, M11.4) |
| `705c3bbf7047` | `1e4901cd1553` | fix(core): a glyph-set manifest is cleaned where it is parsed: the audit row and the list hold no NUL and no unpaired surrogate (ADR-0156 after review R2, M11.4) |
| `32dc022b8d1c` | `d425a517e518` | test(server): a NUL in the id of a card image URL is dropped by the input rule, so the URL is the card; the traversal case keeps its NUL on a real traversal (ADR-0156, M11.4) |
| `302fee83c5c9` | `245bcb6942bb` | docs: ADR-0157 says the cost of a purge is per instance, the statistics line is the dialog's, and the mirror and memory are not erased (review R5 S1, N1, N3, N4, M11.5) |
| `c350d3b2b129` | `fcdf5c64a600` | docs: H5 notes after review R5: the commits, the counts per backend (the byte, statistics and role tests ran on a container with the default naptime) and what was not done (M11.5) |
| `998c20d1c814` | `24d98d686cc5` | docs: ADR-0156 after review R2: cursors are refused, the files and zips a person hands in are cleaned where they are parsed, the credential drift test is recursive; the limits are stated (M11.4) |
| `5005564d9a48` | `e9077660fb8a` | docs: H5 notes: the web typecheck of the new dialog copy and its tests is clean (M11.5) |
| `1776a21b4494` | `f94f9f65bb5e` | docs: review T4-R3 of seshatctl db and the PostgreSQL backup: 3 blockers (a stale --via dump on --resume, a PostgreSQL source not read in one snapshot, decrypt help and matrix rows), 1 should-fix, 6 nits (M11) |
| `8533b7a30a78` | `f543e908423b` | test(server): drop the traversal entry that the input rule made a copy of the first one, and a comment of the mirror test (ADR-0156, M11.4) |
| `359454c19e97` | `9b38555ddacc` | docs: t4-H4 notes after the wider sweep: one more test the input rule flips (db/pg-codecs, not edited, the exact edit written), what main decides, the S2 cursor is done (M11.4) |
| `46deea96e880` | `35899f3162c4` | test(server): the reading with a lone-surrogate reader and a NUL in the querent holds no escape on either backend: the input rule cleans the body, the codec is the second line on PostgreSQL (ADR-0156, M11.4) |
| `34415958b255` | `f88560d4fb12` | docs: Tier 4 orchestrator log: the fixes of reviews R1, R2 and R5, the result of R3, what runs now (M11) |
| `6db15c408dfe` | `19e5e74d52c8` | docs: review T4-R4 of the facade, locks, COMMIT outcome, boot, TLS and roles: 3 blockers (role passwords in the process list and the server log, a lost autocommit write answered retry, the app role reaches other databases), 5 should-fix, 2 nits (M11) |
| `d6a40a29c555` | `93d33f7919e5` | fix(cli): migrate --via --resume compares the dump it reuses with the source as it is now, and a load through a dump is verified against the source read again (review R3 B1, M11.3) |
| `d787550e4fa2` | `8942ecc27e89` | fix(cli): a PostgreSQL source is read as one REPEATABLE READ READ ONLY snapshot by db export, migrate and verify (review R3 B2, M11.3) |
| `cae7c688acbd` | `c661314469d3` | fix(cli): backup decrypt says both ways, db migrate --via says its dump is plain text, the matrix follows backup on PostgreSQL (review R3 B3, M11.3) |
| `8bf61bc21b66` | `f18419f1abef` | fix(server): backup verify --restore-to a database that holds data says it is no scratch database, on both archive kinds (review R3 S1, M11.3) |
| `4624592b0741` | `0c1a42a23bb9` | fix(db): a write outside a transaction whose reply is lost after it was sent is outcome_unknown, not the retryable outage: the pool client is taken first, so a failure before sending stays unavailable, and reads keep it (review R4 B2, ADR-0155) |
| `a213daa3a729` | `a3738e178f83` | fix(deploy): the roles job gives psql no password and keeps the statements that carry them out of the server log (review R4 B1, M11.4) |
| `c60c432b3cb4` | `421df933ae93` | docs: the roles job and the passwords (ADR-0153 decision 13), MAINTAIN can set the clustered-index flag (CLUSTER), the app role is limited in its own database only (review R4 B1, B3, S4, M11.4) |
| `83f88ecceac9` | `53bdb4c86a7d` | fix(deploy): the roles job drops the line ends of the admin password as initdb does (review R4 B1, M11.4) |
| `e69864948e73` | `91c232793b8f` | docs: T4-H1a notes after review R4: how B1 was reproduced and proved, B3 and S4, what the roles job still lets leak (M11.4) |
| `55265e899a4a` | `d0999d560020` | fix(mcp): a tool whose write lost its connection after it was sent answers OUTCOME_UNKNOWN in the HTTP side's words, not "something went wrong", and a failed record of the call does not replace that answer (review R4 S1, ADR-0155) |
| `7c4dde5da0c5` | `0616a3d3a8cc` | fix(oauth): a write whose outcome is unknown is a 503 server_error that says not to repeat the request blindly, never the outage's temporarily_unavailable; proved on a lost code claim and a lost refresh rotation (review R4 S2, ADR-0155) |
| `1bb0587756fb` | `328134929502` | test: the Docker image on PostgreSQL 19 through the deployment's own compose files: roles job, least-privilege app login, a saved and searched reading (P10 with a pending MCP text), restart, outage, backup manifest and purge rewrite (M11) |
| `13ef9ee251c1` | `e6eb4cf97158` | fix(auth): an invitation accept that meets a busy room lock or an outage does not count against the link throttle: a good link is not told to wait for it (review R4 N1, ADR-0155) |
| `4d09a131fe84` | `ee999433a00c` | docs: ADR-0155 and ADR-0149 after review R4: a write outside a transaction is outcome_unknown and how the driver tells, the MCP and OAuth answers and the replay a blind OAuth retry makes, import --as holding room; t4-H2 notes after R4 (M11.4) |
| `7952b4ba90d1` | `3299565d5794` | test: the PostgreSQL Docker smoke accepts a held-back purge rewrite only once the log says it was done, and its notes follow the final runs (M11) |
| `f7e93649d191` | `5e3ceb767b96` | docs: T4-V1 notes list their commits (M11) |
| `fba5903cc2bb` | `f525e1163819` | docs: the documentation brief after the reviews: two parts, what changed, what stays open (M11) |
| `4c4d6aa3b8c7` | `425af27112f0` | fix(cli): db export and verify run the marker check, a dry run of an import wants --data-dir too, a lost lock does not advise --resume where nothing resumes, --clean making two cells equal names the mended cells (review R3 N1-N4, M11.3) |
| `98bf79c2440e` | `c824ea83181d` | docs(cli): db --from and --to say a URL password shows in the process list and name the settings to use instead (review R3 N5, M11.3) |
| `ac9b98fb04dc` | `bb543b232e33` | fix(server): backup verify --restore-to reaches a PostgreSQL scratch with the server's TLS rules; the verdict says a kept scratch has no search index (review R4 S3, R3 N6, M11.3) |
| `2a9c3c832969` | `3aa73e28fe0c` | test(e2e): the PostgreSQL smoke also runs the purge, entity transfer, account and export specs: 42 tests pass on PostgreSQL 19 in about a minute (M11.5) |
| `75c139f955a1` | `5eb8b91c4fa0` | docs: the M11 lines that said planned, OrbStack or 16 to 18 now say what is built and what was decided (M11) |
| `1c1877cf1397` | `17d8f2a57eb1` | docs: POSTGRES.md top note, Search and Purge, and the compose header says what is built and what is open (M11) |
| `ec3f4f643c64` | `87c56120e7bc` | docs: ADR-0151, the CLI matrix, m11-dbtool and the C1 notes after review R3 and R4 S3: what changed, what proves it, the B2 audit, the departures, the counts (M11.3) |
| `ff9c55c3fd61` | `d6ac914d4724` | docs: ADR amendments after Tier 4: REPACK, the search migration, what the CLI and the smoke closed, CLUSTER under MAINTAIN (M11) |
| `c0cbf677b00b` | `d07307b07b2c` | docs: m11-boot: a refused TLS start exits 78, the marker and backup lines follow the CLI that is built now (M11) |
| `768e47daedae` | `52ba72232ec1` | fix(server): backup verify --restore-to does not take the live deployment's database password for the scratch (review R4 S3, advisor) |
| `d3d9114d4e38` | `82bed510d804` | style(server): Biome order of the exports in lib.ts and the format of one test line, which the full check found (M11) |
| `5083a5352c92` | `27c89306eeb7` | docs: M11 status for the end of Tier 4, the backlog's section 6a and the triage's section 11 (M11) |
| `c0a2bd81e48a` | `c9f56b5ba3e5` | docs: POSTGRES.md Backups, Outage behaviour and Moving a diary; the contract, dbtool, backup, pg-migrate and boot handoffs say what the code does at the end of Tier 4 (M11) |
| `e960de2625c1` | `7ce1a5fd821d` | docs: the outage section no longer says a failed backup is recorded in an outage; three wordings; the DOCS commits in the status table and the notes (M11) |
| `22cc7ccb6f53` | `56863b6f4489` | docs: the account cap holds across processes (the room lock), who calls rebuildSearch, and OUTCOME_UNKNOWN is also a lost write outside a transaction: three statements the docs track found stale (M11) |
| `1a461d59387a` | `832447e9fcd9` | test: the differential smoke does not count the backend name in the session answer as a difference (SessionInfo.storage names it by design); 40 requests: 38 same, 2 known, 0 different (M11.5) |
| `52e3e63ef780` | `3ca04ed13416` | docs: review T4-R6 of the fixes of reviews R1 to R5: 2 blockers by the copy rule (exports said to be replaced by backups, TEMPORARY on template1), 2 should-fix, 3 nits (M11) |
| `1a623fbe5bd6` | `b8ba14760b3a` | fix: the purge dialog says only the archives in the backup folder are replaced by newer ones (nothing rotates a db export folder), and template1 grants PUBLIC CONNECT only, not TEMPORARY (review R6 B1 and B2) |
| `5d6e1acf1d00` | `7b81cf232f52` | fix(server): a table that cannot be rewritten no longer keeps a purge from rewriting its own: the attempt skips it and goes on, the newest call's tables come first (review R6 S1, M11.5) |
| `13a6e8a156e9` | `04b487a229aa` | docs: ADR-0157 and POSTGRES.md say what the rewrite does with a stuck table, that a prepared transaction, a standby and a slot are exercised, and that a snapshot of an export or backup has a price (review R6 S1, N1, N2, M11.5) |
| `9ea094952dad` | `fd7503607a0a` | docs: H5 notes after review R6: the stuck table, the exercised holders, the snapshot price, the counts and what was not done (M11.5) |
| `fbc86ff96602` | `5ce5a6fb5e16` | fix(server): the lock and error warnings no longer claim the touched tables hold the text: an older debt is tried last, so they can follow a purge whose own tables were rewritten (review R6 S1, M11.5) |
| `5bb6f44cbce6` | `82948481db9b` | docs: ADR-0157 and the H5 notes: every warning line but snapshot says at least one table, the Docker smoke's matcher changed, the counts after review R6 (M11.5) |
| `2e680ea87af4` | `1a1984cd19f6` | docs: the author e-mail of four commits was rewritten at the owner's word (hash map, citations updated), and the result of the final verification of Tier 4 (M11) |
| `7f1b613430e0` | `c90d665468f4` | feat(core): read a typed I Ching cast: six values, two trigrams and a moving line, or a hexagram number with changing lines |
| `214982aba84b` | `5e3251569dbf` | feat(web): type an I Ching cast instead of choosing each line (ADR-0158) |
| `eb7ea9ff1d2c` | `e0dd074b0c5e` | feat: show the nuclear hexagram (互卦) in the I Ching cast preview and find readings by it (ADR-0159) |
| `e330948a1399` | `f65bfb6d071f` | feat: one field for a typed I Ching cast, its shape told from what is typed, shown with what it read and any problem (ADR-0160) |
| `3f6b4832a81a` | `1f82f1a03d79` | fix: any three typed words are upper trigram, lower trigram and moving line; a hexagram is one or two words (ADR-0160) |
| `398f2790b7f2` | `eb7408672cd3` | feat(web): the typed I Ching field is open by default, its button on the right, its explanation in a toggletip (ADR-0160) |
| `0bf8ae521fa1` | `842fa279ba52` | test(e2e): axe with the typed field's toggletip open, in dark at 320 px; ADR-0160 budget wording |
| `83920ae63723` | `4b840d3903c1` | feat(core): I Ching conventions as settings: hexagram order (King Wen, Fu Xi, Mawangdui), what 6 to 9 mean, the line entered first (ADR-0161) |
| `ba5be8196e82` | `4071c8bacfb1` | feat(web): the I Ching entry, preview and reading page follow the person's conventions: order and layout of the three hexagrams, hexagram numbering, the changing-line mark, what 6 to 9 mean, the line entered first (ADR-0161) |
| `95c50097a3f2` | `a542877f533b` | feat(web): an I Ching section in Settings for the six display and entry conventions (ADR-0161) |
| `a20439720863` | `77784d56c8a6` | test: the I Ching conventions in the browser (order, from the top, reversed and no-change readings, dot mark, layout); the nuclear hexagram is a summary on the reading page (ADR-0161) |
| `5709adcfcedb` | `f127275b1a3e` | docs(ideas): rule packs, a person's own patterns that flag their records, with the I Ching term (nuclear, changing, changing_count) |
| `9ad100e34201` | `14cd95cb8510` | docs(ideas): fix the no-change negative case of the rule-pack worked example (7,8,7,8,7,7; the old cast was the relating hexagram, nuclear 23) |
| `356b68222e72` | `20006e1ac9dd` | docs(ideas): rule packs gain hexagram (any role), trigram (any role) and tags_any, and a list for question_category |
| `8fa10940731f` | `7d15ccdca244` | docs(spec): rules adapter, input kind none and I Ching regrouping |
| `2a3c2c5e92c1` | `84b06d33bc2d` | docs: record the rules SPEC round (decision 32) |
| `c97de302d8d9` | `59cb2705048c` | feat(core): rule packs matcher and checks, and the I Ching regroup block |
| `2e7140e6c67b` | `f20b7dc6ac62` | docs(spec): rule packs run as the newest version of each id |
| `dfb4c243250c` | `683f0ec97a43` | fix(core): check every rule label locale key, __proto__ included |
| `61a8d5beea42` | `0e50d946190e` | feat(core): rulesOfMerged reads the merged data that the pack data route serves |
| `eb57f4ef978f` | `846b27d89db0` | feat(core): register the rules method adapter and check its packs |
| `8267aeecb737` | `6ce2e2340638` | docs: rule packs and regrouping (ADR-0162, authors' guide, how to try) |
| `4c6e5f8474dc` | `9e7cf0743f0a` | fix(core): a rule id repeated across two data files of one pack is refused at import |
| `8df5233d5dea` | `70ef07ce597a` | docs: rule packs, the regroup half choice, hexagram numbering and loader messages |
| `420b796df77b` | `2fdb3b79a743` | docs(spec): rule packs read all their data files; regrouped hexagrams follow the display numbering |
| `36b3091a5c60` | `b1be9006c008` | docs: rule ids are unique across the data files of a pack (after the fix in 4c6e5f84) |
| `e569b07e8489` | `ee5e4fb7828f` | feat(web): rule match badges and regrouped halves on the reading page |
| `87c4e07de71f` | `28d187e45e9b` | fix(web): use the app's 变卦 and 变爻 terms in the regrouped halves |
| `60a6a481fe08` | `de3508235b0f` | fix(web): close the regrouped halves block by default |
