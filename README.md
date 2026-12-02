# opencode-claude-limits

Your Claude subscription limits in the OpenCode v2 sidebar: the 5-hour window, the weekly window and, when your
plan has them, the weekly Opus and Sonnet windows.

![Claude limits panel in the OpenCode sidebar](docs/screenshot.png)

- The bar turns orange from 50 % and red from 80 %.
- Every window shows a countdown to its reset, e.g. `4h 41m` or `4d 6h 21m`.
- Numbers refresh every 5 minutes and after each finished turn. `/claude-limits` (or the command palette) refreshes now.
- If the endpoint fails or rate-limits you, the last numbers stay on screen with a one-line reason and a retry hint.

## Requirements

- OpenCode v2 (a plugin API with TUI slots, `>= 2.4`).
- A Claude subscription (Pro or Max) with Claude Code signed in on the same machine (`claude`). API-key accounts have
  no such limits and show an error.
- Tested on Linux. The macOS Keychain lookup is implemented but has not been tried on a real Mac.

## Install

This is a TUI-only plugin, so it goes in `~/.config/opencode/cli.json`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": ["opencode-claude-limits"]
}
```

With options:

```json
{
  "plugins": [
    {
      "package": "opencode-claude-limits",
      "options": { "refreshIntervalSeconds": 600, "models": false }
    }
  ]
}
```

| Option | Default | Meaning |
|---|---|---|
| `refreshIntervalSeconds` | `300` | How often to poll; minimum `60`. |
| `models` | `true` | Show the weekly Opus and Sonnet windows when reported. |
| `credentialsPath` | `~/.claude/.credentials.json` | Where Claude Code keeps its login (`CLAUDE_CONFIG_DIR` is honoured). |

## How it gets the numbers

The plugin calls `GET https://api.anthropic.com/api/oauth/usage`, the endpoint behind Claude Code's `/usage`. It is
**not a documented public API** and can change or disappear without notice.

It needs your Claude Code access token, so be clear about what it does with it:

- It **reads** the token Claude Code already stored (`~/.claude/.credentials.json`, or the macOS Keychain entry
  `Claude Code-credentials`).
- It sends the token **only** to `api.anthropic.com`, as a bearer header. It never logs it, never writes it anywhere,
  and error messages never contain it.
- It **never refreshes** the token (that would rotate the refresh token under Claude Code). When the token has expired,
  the sidebar says so; running `claude` once renews it.
- It identifies itself honestly (`User-Agent: opencode-claude-limits/<version>`) and does not pose as Claude Code.
  Anthropic may throttle unknown clients on this endpoint; the plugin then backs off using `Retry-After`.
- Parsed numbers (no token) are cached in `$XDG_CACHE_HOME/opencode-claude-limits/usage.json` (mode `0600`), so several
  OpenCode instances share one request instead of each asking.

Whether using a Claude Code token this way fits Anthropic's terms for your account is your call; read them first.

## Development

```sh
bun install
bun run typecheck
bun test
bun run build        # dist/tui.js
```

Try a local build without touching your config:

```sh
OPENCODE_CLI_CONFIG_CONTENT='{"plugins":["/path/to/opencode-claude-limits"]}' opencode
```

The build compiles JSX with the Solid transform and rewrites `solid-js` / `@opentui/solid` imports to the module ids
the OpenCode host provides, because packages under `node_modules` are not compiled by the host.

## License

MIT
