// src/tools.ts — MCP 工具定義
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ChatGPTClient } from './chatgpt-client.js';
import { ChatGPTAuthError, ChatGPTNetworkError } from './errors.js';

function okResponse(data: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify({ success: true, ...data }, null, 2) }],
  };
}

function errResponse(error: unknown) {
  let type = 'ChatGPTError';
  let message = '未知錯誤';
  let hint = '';

  if (error instanceof ChatGPTAuthError) {
    type = 'AuthError'; message = error.message;
    hint = '請重新從瀏覽器匯出 Cookie，並重啟 MCP Server。';
  } else if (error instanceof ChatGPTNetworkError) {
    type = 'NetworkError'; message = error.message;
    hint = '請檢查網路連線，或確認 chatgpt.com 可正常訪問。';
  } else if (error instanceof Error) {
    message = error.message;
  }

  return {
    content: [{ type: 'text' as const, text: JSON.stringify(
      { success: false, error: { type, message, hint: hint || undefined } }, null, 2
    )}],
  };
}

export function registerTools(server: McpServer, client: ChatGPTClient): void {

  // ── 工具 1：認證狀態 ──────────────────────────────────────────────────────
  server.tool(
    'chatgpt_auth_status',
    '檢查 ChatGPT Cookie 認證狀態。驗證 Cookie 是否有效，回傳登入狀態與用戶 ID。',
    {},
    async () => {
      try {
        const s = await client.checkAuth();
        return okResponse({
          authenticated: s.authenticated,
          userId: s.userId || '（未知）',
          sessionAgeMs: s.sessionAgeMs,
          message: s.authenticated
            ? `✅ Cookie 有效，已登入。用戶 ID: ${s.userId}`
            : '❌ Cookie 無效或已過期。請重新匯出 Cookie。',
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 2：發送訊息 ──────────────────────────────────────────────────────
  server.tool(
    'chatgpt_chat',
    [
      '向 ChatGPT 發送訊息。支援：',
      '• 新建對話 / 繼續對話（conversationId）',
    ].join('\n'),
    {
      message: z.string().min(1, '訊息不能為空').max(30_000)
        .describe('要發送給 ChatGPT 的訊息'),
      conversationId: z.string().optional()
        .describe('繼續對話時填入對話 ID（從 chatgpt.com/c/<id> 中取得）'),
    },
    async ({ message, conversationId }) => {
      try {
        const r = await client.chat({ message, conversationId });
        return okResponse({
          conversationId: r.conversationId,
          answer: r.answerText,
          continueWith: { conversationId: r.conversationId },
          conversationUrl: r.conversationId
            ? `https://chatgpt.com/c/${r.conversationId}` : undefined,
        });
      } catch (err) { return errResponse(err); }
    }
  );
}
