# chatgpt-web-mcp

MCP server for **ChatGPT Web** — cookie-based authentication, no API key required.

**Version 2.0.0** — 14 MCP tools with model switching, conversation management, file upload, and deep research support.

## Features

- 🤖 **14 MCP Tools** — Enhanced from v1 (was 2 tools only)
- 🔀 **Model Switching** — Switch between GPT-4o, o3, o1, and other available models
- 💬 **Conversation Management** — Create, list, switch, delete, and export conversations
- 🔍 **Smart Web Search** — Auto-detect research keywords (latest, current, 2025, etc.)
- 📁 **File Upload** — Send images, PDFs, and documents to ChatGPT
- 🧠 **Deep Research & Think Longer** — Enable advanced reasoning modes
- 🔄 **Message Regeneration** — Regenerate ChatGPT's last response
- 🛡️ Cookie-based login (no OpenAI API key needed)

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

## MCP Tools (14 total)

| # | Tool | Description |
|---|------|-------------|
| 1 | `chatgpt_auth_status` | Check authentication status |
| 2 | `chatgpt_chat` | Send message (supports model, web search) |
| 3 | `chatgpt_new_chat` | Create new conversation |
| 4 | `chatgpt_select_model` | Switch model (gpt-4o, o3, o1, etc.) |
| 5 | `chatgpt_get_model` | Get current active model |
| 6 | `chatgpt_get_conversation` | Get all messages in current conversation |
| 7 | `chatgpt_list_conversations` | List all saved conversations |
| 8 | `chatgpt_switch_conversation` | Switch to a specific conversation |
| 9 | `chatgpt_delete_conversation` | Delete a conversation |
| 10 | `chatgpt_upload_file` | Upload files (images, PDFs) |
| 11 | `chatgpt_enable_think_longer` | Enable deep thinking mode (o1/o3) |
| 12 | `chatgpt_enable_deep_research` | Enable deep research mode |
| 13 | `chatgpt_export_conversation` | Export as markdown/JSON |
| 14 | `chatgpt_regenerate` | Regenerate last response |

### Tool Details

#### `chatgpt_chat` (Enhanced)
Send a message to ChatGPT with optional model switching and web search.

| Parameter | Type | Description |
|---|---|---|
| `message` | string (required) | The message to send |
| `conversationId` | string (optional) | Continue an existing conversation |
| `model` | string (optional) | Switch model: auto, gpt-4o, gpt-4o-mini, o3, o3-mini, o1, o1-mini, gpt-4.5 |
| `enableSearch` | boolean (optional) | Enable web search (auto-detected for research keywords) |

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
