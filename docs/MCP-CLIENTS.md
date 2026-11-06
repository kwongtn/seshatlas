# Connecting LLM clients to Seshatlas (MCP)

Seshatlas has a built-in MCP server so a model can read your journal and **propose** interpretations. It cannot draw,
shuffle or pick a card, it cannot change your record, and everything it writes waits in your **Pending queue** until you
accept it (principle P10). What a client sees is decided by you, per client: scopes, a redaction profile (default
`pseudonymize`: names become "Person A"), whether it may see client entities (default no), and a rate limit (default
60 calls a minute).

**MCP is off until you switch it on** (Settings → Connected apps). Until then `/mcp`, the OAuth endpoints and their
metadata answer `404`, and nobody can register an app. See "Switching MCP on and off" below.

There are three ways in. Pick by where the client runs.

| Client | Where it runs | Use | Needs a public https URL? |
|---|---|---|---|
| Claude Desktop, Claude Code, any stdio client | your computer | the `seshatlas-mcp` bridge + a local token | no |
| Claude Code, MCP Inspector, Gemini CLI / Antigravity CLI | your computer | HTTP to `http://127.0.0.1:<port>/mcp` with a token header, or OAuth on loopback | no |
| claude.ai custom connector, ChatGPT connector, Gemini app, Grok connector (unverified) | the vendor's cloud | OAuth over https | **yes** |

Server URL for everything below: `<origin>/mcp` (the Connected apps screen shows it; `GET /api/mcp/status`).

**Client priority (owner decision, 2026-11-05):** Claude is the first-class client, then ChatGPT, then Gemini, then Grok.
In practice: a Claude problem is a bug we fix first; ChatGPT and Gemini get the same OAuth surface and are fixed when we
can reproduce the problem; Grok is best effort and **has not been tried against a real client** (section 3). Nothing in the
server is client-specific: the redirect lists and defaults below are the only per-vendor settings.

## Switching MCP on and off

- **Owner switch.** Settings → Connected apps has a switch ("Let apps connect", `PUT /api/mcp/enabled`). It is **off** on a new install and in
  `deploy/docker-compose.yml`. It is read on every request, so it takes effect at once, with no restart. Turning it on or
  off is written to the audit log (`mcp.enabled`, `mcp.disabled`).
- **Operator override.** If `SESHATLAS_MCP_ENABLED` is set to `true` or `false` in the server's environment, that wins in
  either direction and the switch in the app is locked (Connected apps says so; `GET /api/mcp/status` reports
  `source: operator`). Leave it empty or unset to let the switch decide. `false` is the way to make MCP impossible to enable
  from a browser.
- **Off keeps your apps.** Apps, grants, tokens and queued proposals stay (you can still edit, revoke or delete them); they cannot
  be used while MCP is off, and turning it back on restores them. A token that expired in the meantime stays expired
  (access tokens last an hour, local tokens 90 days by default, refresh tokens 30 days).

## Permissions: small to start, more when you say so

- An app that does not say which scopes it needs (`claude.ai` does not) gets **`context:read`** only: moon and lunar-calendar
  facts for a date. No decks, readings, people, statistics or writing. `packs:read` is not in that default because the card
  meanings it returns include your personal card-overlay notes. An app that does send `scope` is shown exactly that. On the
  consent screen you can also **tick scopes the app did not ask for**.
- When an approved app calls something it has no permission for, it is refused with HTTP `403` and
  `WWW-Authenticate: Bearer error="insufficient_scope", scope="<what the call needs>", resource_metadata="..."` (MCP
  authorization spec 2026-07-28, "Scope Challenge Handling"). A client that follows the spec asks again, adding those scopes
  to what it asked before; you then see "this app already has X and is asking for Y" on the consent screen.
- **Every such refusal also leaves a permission request** for you (one per app and set of missing permissions, counted,
  gone after 7 days). You can **Allow** (the permissions it needed, fewer, or others), or **Deny**, optionally "do not ask
  again for 24 hours" (the app stays refused and nothing is queued). Allowing changes the app's grant, so **the token it already
  holds works on its next call**: no new sign-in. This is the only way a local (stdio) token can get more.
- Nothing an app does can allow itself anything: the permission routes need your browser session, never a bearer token. You can
  widen or narrow an app at any time in Settings → Connected apps; narrowing and revoking work on the next call.
- No permission lets an app accept, reject or draw anything. `interpretations:write` only puts text in your Pending queue.
- High-risk permissions are marked: `entities:read_sensitive` (birth data, stories, gender) and `interpretations:write`.

## 1. Local clients with a token (stdio)

1. In Seshatlas switch **MCP on** (Settings → Connected apps), choose **Create a local token**, keep the defaults (the minimal scope, or tick more),
   copy the token (`slp_...`). It is shown once and stored only as a hash. Revoke it there at any time. Without the
   browser: `seshatctl mcp token --data-dir <dir>` prints one (same record, same minimal default scopes; add `--scopes "readings:read stats:read"` to grant more).
2. Build the bridge once: `corepack pnpm --filter @seshatlas/mcp build` gives `packages/mcp/dist/seshatlas-mcp.js`.
   It speaks MCP on stdin/stdout and forwards each message to your server over HTTP. It has no tools of its own: there
   is one implementation of the tools, the HTTP one.
3. Environment: `SESHATLAS_URL` (default `http://localhost:8787`), `SESHATLAS_TOKEN` or `SESHATLAS_TOKEN_FILE` (or
   `~/.config/seshatlas/token`). The bridge refuses to send a token over plain http to a non-loopback host unless
   `SESHATLAS_ALLOW_INSECURE=1`.

**Claude Desktop** (`claude_desktop_config.json`, Settings > Developer > Edit Config):

```json
{
  "mcpServers": {
    "seshatlas": {
      "command": "node",
      "args": ["/absolute/path/to/seshatlas/packages/mcp/dist/seshatlas-mcp.js"],
      "env": { "SESHATLAS_URL": "http://localhost:8787", "SESHATLAS_TOKEN": "slp_..." }
    }
  }
}
```

**Claude Code**:

```sh
claude mcp add --transport stdio --env SESHATLAS_URL=http://localhost:8787 --env SESHATLAS_TOKEN=slp_... \
  seshatlas -- node /absolute/path/to/seshatlas/packages/mcp/dist/seshatlas-mcp.js
```

(Put an option such as `--transport stdio` between `--env` and the name, or the CLI reads the name as another
`KEY=value`.) Or skip the bridge and talk HTTP with the same token:
`claude mcp add --transport http seshatlas http://127.0.0.1:8787/mcp --header "Authorization: Bearer slp_..."`.

The skill file `skills/seshatlas/SKILL.md` (same text in `packages/mcp/skill/`) teaches a skills-capable client how to
work with the tools; copy it into the client's skills folder.

## 2. OAuth on loopback (CLI clients)

Claude Code (`/mcp` in a session), Gemini CLI / Antigravity CLI and the MCP Inspector can authorize with OAuth against
`http://127.0.0.1:<port>/mcp` while Seshatlas runs in development mode or with `SESHATLAS_PUBLIC_URL` set to a loopback
URL. They register themselves (dynamic client registration) with a callback like `http://localhost:<port>/callback`
(any loopback port is an allowed *pattern*). A new app starts **pending**: your browser opens `/oauth/consent`, you see
the app name, the redirect host, where and when the app registered, the scopes, the redaction profile that will apply, and
approve or deny. Powerful (high-risk) permissions an app asks for are **not ticked**: tick one only if you mean to give it.
A client that picks a new port on every run keeps working: a loopback callback matches on **any port** (RFC 8252 section
7.3), as long as the scheme, the host (`localhost`, `127.0.0.1` and `[::1]` are different hosts) and the path are the ones it
registered; the code is then bound to the exact address that was used. If you want the registered port and nothing else,
start the server with `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` (ADR-0035).

## 3. Hosted connectors (claude.ai, ChatGPT, Gemini app, Grok)

These clients call your server from the vendor's cloud, so the server needs a **reachable https URL** and
`SESHATLAS_PUBLIC_URL` must be that URL (`https://journal.example.com`, no path). That URL becomes the OAuth issuer and
`<url>/mcp` the audience of every token; with any other value remote OAuth stays off (`/oauth/*` answer 404; the Connected
apps screen says why).

Built-in redirect URI patterns (checked 2026-11-01; add more with `SESHATLAS_OAUTH_REDIRECT_ALLOW`, comma separated):
`https://claude.ai/api/mcp/auth_callback`, `https://claude.com/api/mcp/auth_callback`,
`https://chatgpt.com/connector_platform_oauth_redirect`, `https://chatgpt.com/connector/oauth/*`, and the loopback patterns
`http://127.0.0.1:*/*`, `http://localhost:*/*`, `http://[::1]:*/*`.

- **claude.ai**: Settings > Connectors > Add custom connector, URL `https://<your domain>/mcp`. Claude registers itself,
  you approve it in Seshatlas.
- **ChatGPT**: create a custom MCP connector (developer mode / apps), URL `https://<your domain>/mcp`, authentication
  OAuth. ChatGPT sends `resource`, uses PKCE `S256` and prefers client ID metadata documents; Seshatlas offers dynamic
  registration only, which ChatGPT supports.
- **Gemini CLI / Antigravity CLI**: `settings.json` `"mcpServers": { "seshatlas": { "httpUrl": "https://<your domain>/mcp" } }`,
  then `/mcp auth seshatlas` (needs a browser on the same machine).

- **Grok (xAI): UNVERIFIED, never tried against a real Grok client.** Research from xAI's documentation on 2026-11-05
  (the pages carry no dates or versions; a fetch tool summarised them, so treat the wording as paraphrase):
  - *grok.com Connectors* (`grok.com/connectors`, New connector, Custom) accepts a remote MCP server URL. The server must be
    reachable from the public internet (localhost and private addresses are refused), so it needs the same https URL as
    above. Streamable HTTP is the transport to use (SSE is mentioned as possible only through a tunnel such as ngrok, and
    Seshatlas does not offer it). Authentication is completed in Grok ("OAuth or API keys ... you will still complete that
    flow in Grok"). Business and Enterprise teams need an admin to provision the connector first. xAI says connectors are
    available to all Grok users; two third-party guides say a paid plan is needed (unverified).
  - *xAI API (Responses API) remote MCP tool*: takes `server_url`, `server_label`, `allowed_tools`, an `authorization`
    token (sent as the Authorization header) and custom `headers`; Streamable HTTP and SSE. **No OAuth flow is documented
    for it**, so there you would hand Grok a bearer token. A token from Seshatlas's local-token dialog (Settings,
    Connected apps) is the closest fit; it should not be a token you would mind losing, because the key then lives in
    an API call (give it the smallest scopes).
  - *Grok Build CLI* (`grok mcp add --transport http <name> <url>`): "OAuth handled automatically" with a browser flow; also
    stdio and `--header`. Whether it does dynamic client registration, PKCE or discovery is not documented.
  - **Not documented by xAI:** whether the consumer connectors use OAuth with dynamic client registration (RFC 7591), PKCE,
    or the discovery documents (RFC 8414, RFC 9728), and **which redirect URI Grok uses**. One GitHub issue (September 2026,
    unofficial, one reporter) logs Grok sending `https://grok.com/connectors-oauth-exchange-code/` and says Grok uses PKCE
    with dynamic registration, public client (`token_endpoint_auth_method: none`) and finds the server through the
    `resource_metadata` of a `WWW-Authenticate` header; the same issue also quotes `https://grok.com/connectors/oauth/callback`,
    so the string is not settled. An Auth0 forum thread reports a new registered client on every reconnect, so expect Grok
    to appear several times in Connected apps.
  - If you want to try it: set `SESHATLAS_OAUTH_REDIRECT_ALLOW=https://grok.com/connectors-oauth-exchange-code/` (and the other
    string if the first is refused), add the connector with
    `https://<your domain>/mcp`, approve it in Seshatlas, and report what happens. Seshatlas already offers what the
    unofficial account says Grok needs (dynamic registration, PKCE S256, `resource_metadata` discovery), but nothing here
    was observed. Nothing in the code was changed for Grok.
- **Redirect URIs other vendors document** (for the allow-list; code unchanged): Claude `https://claude.ai/api/mcp/auth_callback`
  (already built in) and, for Claude Code, a loopback `http://localhost:<port>/callback` (covered by the loopback patterns);
  ChatGPT `https://chatgpt.com/connector_platform_oauth_redirect` or `https://chatgpt.com/connector/oauth/{callback_id}`
  (both built in); Gemini CLI `http://localhost:<random-port>/oauth/callback` (loopback pattern). Gemini Enterprise
  custom MCP servers use `https://vertexaisearch.cloud.google.com/oauth-redirect` and need an **OAuth client created by
  hand** (client ID and secret entered in Google's console, Streamable HTTP over https, pre-GA as of the vendor page of
  2026-09-15): that URI is **not** in Seshatlas's built-in list and a static client is not something Seshatlas's
  dynamic-registration-only server offers, so treat Gemini Enterprise as unsupported for now. For the Gemini consumer app no
  official page was found.

Menu names change often; the URL, the OAuth flow and the redirect URIs above are what matter.

### Getting a reachable https URL

Pick one; both give you TLS and a stable name.

- **Tailscale Funnel** (public, no port forwarding): enable HTTPS and MagicDNS for the tailnet, then
  `tailscale funnel 8787` on the machine that runs Seshatlas (check the current flags with `tailscale funnel --help`; Funnel
  listens on 443, 8443 or 10000 and the address is `https://<machine>.<tailnet>.ts.net`). Set
  `SESHATLAS_PUBLIC_URL=https://<machine>.<tailnet>.ts.net`. Funnel has non-configurable bandwidth limits.
- **Cloudflare Tunnel**: `cloudflared tunnel login`, `cloudflared tunnel create seshatlas`, a `config.yml` that points the
  tunnel at `http://localhost:8787`, `cloudflared tunnel route dns seshatlas journal.example.com`, then
  `cloudflared tunnel run seshatlas`. Set `SESHATLAS_PUBLIC_URL=https://journal.example.com`.
- **Your own server**: `deploy/` has Docker Compose and a Caddyfile (automatic certificates, `/mcp` unbuffered, 1 MB body
  limit there, `Authorization` and OAuth query values kept out of the log).

`SESHATLAS_TRUST_PROXY=true` tells Seshatlas to read the client address from the **last** `X-Forwarded-For` entry and the
scheme from `X-Forwarded-Proto`. Turn it on only when exactly one proxy you control sits in front and sets them (Caddy in
`deploy/` does). Whether Tailscale Funnel and cloudflared set those headers was **not verified**; without them leave it
`false`: the login throttle then sees every visitor as the local proxy and becomes one shared bucket.

### What exposing the instance means

A public URL puts your **whole journal app** on the internet, not just `/mcp`: the login page, the API and the setup
screen answer to anyone. What stands between a stranger and your data:

- the first-run **setup code** (ADR-0014): finish setup before you publish the URL;
- the login throttle (exponential back-off per address and globally; a stranger can slow your own logins, not guess a long
  passphrase), Argon2id, `Secure` `__Host-` cookies, CSRF tokens, strict headers;
- at `/mcp`: bearer tokens only (1 hour access tokens bound to your URL), scopes, per-client rate limit, `Host` and `Origin`
  checks, no CORS; unapproved apps get nothing; revoking an app stops it at once.

Use a long passphrase, keep the disk encrypted, and revoke apps you no longer use. Anyone who can reach the URL can *register*
a client (rate limited to 10 per hour per address, at most 20 waiting, deleted after 24 hours) but cannot get a token unless you
approve it on the consent screen: **read the app name and the redirect host there**; the name is whatever the app calls
itself. Deny anything you did not just start yourself. If you only use local clients, leave `SESHATLAS_PUBLIC_URL` unset or
loopback and do not publish anything. Leave the Settings switch off, or set `SESHATLAS_MCP_ENABLED=false`, and the MCP and
OAuth endpoints do not exist (404).

## What the tools return

Sixteen tools (`get_policy`, `list_decks`, `get_deck`, `get_card`, `list_spreads`, `get_spread`, `search_readings`,
`get_reading`, `get_context_bundle`, `list_entities`, `get_entity`, `get_astro_context`, `get_entity_chart`,
`get_statistics`, `list_open_predictions`, `add_interpretation`), four resource templates and one prompt per installed
prompt template. Only accepted interpretations are visible. `get_entity_chart` has the lunar and moon facts of the birth moment plus the 紫微斗数, 八字 and Western natal charts (calculations only), and answers `UNAVAILABLE` under a redaction profile that hides birth data (ADR-0047); `get_astro_context` also returns the Western sky.
Client entities are invisible unless you allow them and they consented. Every content response is recorded as an export
(`mcp:<client>`), every call in the audit log. Details: `docs/adr/0022-mcp-server-and-visibility.md`.

## In the app

- **Settings → Connected apps** (`/settings/apps`): the **Let apps connect** switch (off by default; turning it on asks first and says
  what it opens; a locked switch says which way the operator set `SESHATLAS_MCP_ENABLED`), the state of the MCP server (the address
  to give a connector, whether hosted connectors can reach it), every app and local token with its permissions, how people appear to
  it, last use and calls, and Edit, Revoke, Delete and **Create a local token** (a new token starts with only the server's default
  permissions, the rest folded below with their risk; the token and the Claude Desktop / Claude Code snippets are shown once).
  While MCP is off the page stays readable but tokens cannot be created.
- **Settings → Permissions** (`/settings/permissions`): every approved app against every permission: allowed, asking, asked and
  refused, asked and not allowed, never asked, with last use and calls. Allow or take away in place (a high-risk permission asks
  first); a change applies from the app's next call. Below, "Things no app may ever do" (UI only, always denied).
- **Permission requests** (**Pending → Permission requests**, a mark beside the Pending badge, a note on Home): what an approved app
  tried and was refused for. Allow (fewer or more), Deny, or Deny and don't ask again for 24 hours. Nothing opens by itself.
- **`/oauth/consent?request=...`**: where `/oauth/authorize` sends your browser. You log in first if needed, read the app's
  name (its own words) and the redirect host, see what it asked for (or the minimal set it starts with, when it sent no scope),
  tick the permissions you give (the ones it asked for are ticked; "Also give it" offers the rest, unticked, with their risk),
  choose how people appear and whether it may see clients, then Approve or Deny. An app that already has some permissions and asks
  for more reads "already has X and is asking for Y". Approving a new app is also approving the app for the first time. If MCP was
  switched off meanwhile the screen says so.
- **Pending** (`/pending`, badge in the navigation): what apps proposed. Accept as it is, Edit then accept (both confirm first,
  saying what will happen), or Reject. Only you can: the routes refuse bearer tokens.
- **Settings → Audit log** (`/settings/audit`, filters by app and action): tool calls, sign-ins and your decisions, as
  sentences, with no content.

## What was and was not verified

Verified by tests in this repository: the OAuth flow with the official TypeScript SDK client (discovery, dynamic
registration, PKCE, `resource`, refresh rotation, revocation), the 2025-06-18 and 2026-07-28 protocol shapes against `/mcp`,
the stdio bridge against a local server, the MCP Inspector CLI (below), and the Caddyfile (`caddy validate`).

**Not verified: any real hosted client.** claude.ai, ChatGPT, the Gemini app and Grok were not connected to a running instance
(no public URL and no accounts were available to the author). Their redirect URIs and behaviours come from vendor
documentation read on 2026-11-01 (OpenAI: developers.openai.com/plugins/build/auth; Anthropic: code.claude.com/docs/en/mcp
and the custom connector help article; Gemini CLI: geminicli.com/docs/tools/mcp-server). SPEC section 16 asks for a manual
check with Claude Desktop/claude.ai and one of ChatGPT or Gemini CLI: do it before relying on this.

## MCP Inspector (run by hand on 2026-11-04)

The official Inspector, `@modelcontextprotocol/inspector` 2.13.0 (`npx -y @modelcontextprotocol/inspector --version`), in CLI
mode against a real `tsx src/main.ts` server on a throwaway data directory (`SESHATLAS_ENV=development`,
`SESHATLAS_PORT=8799`) with a local token from `POST /api/connected-apps/local-tokens`. The exact commands (the token
shown as `<token>`; `--cli` and `--transport` must come as written, the URL is the target):

```sh
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8799/mcp --transport http \
  --header "Authorization: Bearer <token>" --method tools/list
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8799/mcp --transport http \
  --header "Authorization: Bearer <token>" --method tools/call --tool-name get_policy
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8799/mcp --transport http \
  --header "Authorization: Bearer <token>" --method tools/call --tool-name list_decks
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8799/mcp --transport http \
  --header "Authorization: Bearer <token>" --method resources/templates/list
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8799/mcp --transport http \
  --header "Authorization: Bearer <token>" --method prompts/list
```

Result: `tools/list` returned the 16 tools with valid JSON Schemas (`additionalProperties: false`, read-only hints on
all but `add_interpretation`); `get_policy` returned the policy text; `list_decks` returned the RWS deck (78 cards);
`resources/templates/list` returned the four `seshatlas://` templates; `prompts/list` returned `tpl.standard-tarot` and
`tpl.concise-tarot`. With no header, or a bad token, the Inspector received the `401` challenge, found the protected
resource metadata and tried to start OAuth (`auth_required: Interactive OAuth requires a TTY ...` in a non-interactive
shell), which is the behaviour a client should show. The server log held no token. The Inspector was run by hand and is
**not** in CI: it downloads from npm, so it is not reliable offline. CI instead runs
`apps/server/src/mcp/sdk-client.test.ts`, which drives the official TypeScript SDK client (`@modelcontextprotocol/client`
2.4.0) through discovery, dynamic registration, PKCE, refresh rotation and revocation in-process.

