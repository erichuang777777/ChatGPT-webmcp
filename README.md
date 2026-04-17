# chatgpt-web-mcp

MCP server for **ChatGPT Web** — cookie-based authentication, no API key required.

## Features

- Send messages to ChatGPT via browser automation (Playwright)
- Continue existing conversations by ID
- Check authentication status
- Cookie-based login (no OpenAI API key needed)

## Quick Start

### 1. Install dependencies

```bash
npm install
npx playwright install chromium
```

### 2. Export cookies (interactive login)

```bash
node dist/index.js setup
# or: npm run login
```

This opens a browser window. Log in to [chatgpt.com](https://chatgpt.com) and press Enter. Cookies are saved to `~/chatgpt-cookies.json`.

### 3. Configure Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "chatgpt-web": {
      "command": "npx",
      "args": ["-y", "chatgpt-web-mcp"],
      "env": {
        "CHATGPT_COOKIES_PATH": "/Users/you/chatgpt-cookies.json"
      }
    }
  }
}
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `CHATGPT_COOKIES_PATH` | `./chatgpt-cookies.json` | Path to cookie file |
| `LOG_LEVEL` | `info` | Log verbosity (`debug`, `info`, `warn`, `error`) |

## MCP Tools

### `chatgpt_auth_status`

Check if the current cookies are valid.

### `chatgpt_chat`

Send a message to ChatGPT.

| Parameter | Type | Description |
|---|---|---|
| `message` | string (required) | The message to send |
| `conversationId` | string (optional) | Continue an existing conversation |

**Response:**
```json
{
  "success": true,
  "conversationId": "abc123",
  "answer": "ChatGPT's response...",
  "conversationUrl": "https://chatgpt.com/c/abc123"
}
```

## Development

```bash
npm run build        # Compile TypeScript
npm run dev          # Watch mode
npm test             # Run tests
npm run lint         # Lint
npm run smoke        # Smoke tests
```

## Cookie Expiry

ChatGPT session cookies typically last 30–90 days. Re-run `node dist/index.js setup` when you get auth errors.

## License

MIT
