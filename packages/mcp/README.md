# @seshatlas/mcp

The MCP surface of Seshatlas, as a workspace package (private, not published to npm):

- `src/tools.ts`, `src/resources.ts`, `src/instructions.ts`: tool, resource and prompt definitions and the server
  instructions. The server (`apps/server`) implements them.
- `src/bridge.ts`, `src/main.ts`: `seshatlas-mcp`, a stdio bridge for MCP clients that only speak stdio.
- `skill/SKILL.md`: the skill file for clients that support skills. `skills/seshatlas/SKILL.md` at the repository
  root is a byte-identical copy; both must equal the block in SPEC section 11.7 (a test checks it).

## The stdio bridge

`seshatlas-mcp` reads newline-delimited JSON-RPC on stdin, POSTs each message to `<SESHATLAS_URL>/mcp` with
`Authorization: Bearer <token>`, and writes the replies (JSON or SSE) to stdout, one per line. It is a transparent
forwarder: it keeps no session, adds the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers that the
protocol asks for, and turns HTTP failures into JSON-RPC errors that never echo the response body or the token.

| Variable | Meaning |
| --- | --- |
| `SESHATLAS_URL` | Server base URL. Default `http://localhost:8787`. |
| `SESHATLAS_TOKEN` | Local token from Seshatlas > Connected apps. |
| `SESHATLAS_TOKEN_FILE` | File whose first line is the token. Default `~/.config/seshatlas/token`. |
| `SESHATLAS_ALLOW_INSECURE` | `1` allows the token over plain http to a non-loopback host. |

Plain http is refused for any host except `localhost`, `127.0.0.1` and `[::1]`. Exit code 78 means a
configuration error (one line on stderr, never the token).

```sh
corepack pnpm --filter @seshatlas/mcp build        # dist/seshatlas-mcp.js
claude mcp add seshatlas -e SESHATLAS_URL=http://localhost:8787 -e SESHATLAS_TOKEN=... -- seshatlas-mcp
```

Claude Desktop (`claude_desktop_config.json`): `{"mcpServers":{"seshatlas":{"command":"seshatlas-mcp"}}}` with the
variables above in the environment or the token file. The package is private, so put the built file on your `PATH`
as `seshatlas-mcp` (for example a symlink) instead of using `npx`.

## Tests

```sh
corepack pnpm exec vitest run --project mcp
corepack pnpm --filter @seshatlas/mcp typecheck
```

The bridge tests run against a real `node:http` server on `127.0.0.1` with an ephemeral port.
