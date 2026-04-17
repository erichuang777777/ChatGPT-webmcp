// src/tools.ts — MCP 工具定義
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ChatGPTClient } from './chatgpt-client.js';
import { ChatGPTAuthError, ChatGPTNetworkError } from './errors.js';
import type { ModelName } from './types.js';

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
    hint = '請重新執行 npm run login 匯出 Cookie。';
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

const MODEL_ENUM = z.enum(['auto', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o3-mini', 'o1', 'o1-mini', 'gpt-4.5'] as const);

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
            : '❌ Cookie 無效或已過期。請重新執行 npm run login。',
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 2：發送訊息（增強版） ────────────────────────────────────────────
  server.tool(
    'chatgpt_chat',
    [
      '向 ChatGPT 發送訊息。支援：',
      '• 新建對話 / 繼續對話（conversationId）',
      '• 模型切換（model）',
      '• 智能網頁搜尋（enableSearch）',
    ].join('\n'),
    {
      message: z.string().min(1, '訊息不能為空').max(30_000)
        .describe('要發送給 ChatGPT 的訊息'),
      conversationId: z.string().optional()
        .describe('繼續對話時填入對話 ID（從 chatgpt.com/c/<id> 中取得）'),
      model: MODEL_ENUM.optional()
        .describe('模型選擇：auto, gpt-4o, gpt-4o-mini, o3, o3-mini, o1, o1-mini, gpt-4.5'),
      enableSearch: z.boolean().optional()
        .describe('是否啟用網頁搜尋（預設自動偵測關鍵詞）'),
    },
    async ({ message, conversationId, model, enableSearch }) => {
      try {
        const r = await client.chat({ message, conversationId, model: model as ModelName | undefined, enableSearch });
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

  // ── 工具 3：建立新對話 ────────────────────────────────────────────────────
  server.tool(
    'chatgpt_new_chat',
    '建立一個新的 ChatGPT 對話。',
    {},
    async () => {
      try {
        await client.newChat();
        return okResponse({ message: '✅ 新對話已建立' });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 4：切換模型 ──────────────────────────────────────────────────────
  server.tool(
    'chatgpt_select_model',
    '切換 ChatGPT 使用的 AI 模型。',
    {
      model: MODEL_ENUM
        .describe('目標模型：auto, gpt-4o, gpt-4o-mini, o3, o3-mini, o1, o1-mini, gpt-4.5'),
    },
    async ({ model }) => {
      try {
        await client.selectModel(model as ModelName);
        return okResponse({ model, message: `✅ 已切換至模型：${model}` });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 5：取得當前模型 ──────────────────────────────────────────────────
  server.tool(
    'chatgpt_get_model',
    '取得 ChatGPT 目前使用的 AI 模型。',
    {},
    async () => {
      try {
        const model = await client.getModel();
        return okResponse({ model });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 6：取得對話內容 ──────────────────────────────────────────────────
  server.tool(
    'chatgpt_get_conversation',
    '取得目前對話中的所有訊息（用戶與助手）。',
    {},
    async () => {
      try {
        const messages = await client.getConversation();
        return okResponse({
          messages,
          count: messages.length,
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 7：列出所有對話 ──────────────────────────────────────────────────
  server.tool(
    'chatgpt_list_conversations',
    '列出 ChatGPT 側邊欄中的所有已保存對話。',
    {},
    async () => {
      try {
        const conversations = await client.listConversations();
        return okResponse({
          conversations,
          count: conversations.length,
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 8：切換對話 ──────────────────────────────────────────────────────
  server.tool(
    'chatgpt_switch_conversation',
    '切換到指定的 ChatGPT 對話。',
    {
      conversationId: z.string().min(1)
        .describe('對話 ID（從 chatgpt.com/c/<id> 中取得，或從 list_conversations 取得）'),
    },
    async ({ conversationId }) => {
      try {
        await client.switchConversation(conversationId);
        return okResponse({
          conversationId,
          message: `✅ 已切換至對話：${conversationId}`,
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 9：刪除對話 ──────────────────────────────────────────────────────
  server.tool(
    'chatgpt_delete_conversation',
    '刪除一個 ChatGPT 對話。',
    {
      conversationId: z.string().min(1)
        .describe('要刪除的對話 ID'),
    },
    async ({ conversationId }) => {
      try {
        await client.deleteConversation(conversationId);
        return okResponse({
          conversationId,
          message: `✅ 對話已刪除：${conversationId}`,
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 10：上傳檔案 ─────────────────────────────────────────────────────
  server.tool(
    'chatgpt_upload_file',
    '上傳檔案到 ChatGPT 對話中（圖片、PDF 等）。',
    {
      filePath: z.string().min(1)
        .describe('檔案的本地路徑（絕對路徑）'),
    },
    async ({ filePath }) => {
      try {
        const result = await client.uploadFile(filePath);
        return okResponse({ ...result });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 11：啟用深度思考（Think Longer） ─────────────────────────────────
  server.tool(
    'chatgpt_enable_think_longer',
    '啟用 ChatGPT 深度思考模式（使用 o1 或 o3 模型進行更深層的推理）。',
    {},
    async () => {
      try {
        const result = await client.enableThinkLonger();
        return result.success
          ? okResponse({ ...result })
          : errResponse(new Error(result.message));
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 12：啟用深度研究 ─────────────────────────────────────────────────
  server.tool(
    'chatgpt_enable_deep_research',
    '啟用 ChatGPT 深度研究模式（附件選單 → Deep Research，需要訂閱，每月 250 次額度）。',
    {},
    async () => {
      try {
        const result = await client.enableDeepResearch();
        return result.success
          ? okResponse({ ...result })
          : errResponse(new Error(result.message));
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 13：匯出對話 ─────────────────────────────────────────────────────
  server.tool(
    'chatgpt_export_conversation',
    '將目前對話匯出為 Markdown 或 JSON 格式。',
    {
      format: z.enum(['markdown', 'json']).optional()
        .describe('匯出格式：markdown（預設）或 json'),
    },
    async ({ format = 'markdown' }) => {
      try {
        const content = await client.exportConversation(format as 'markdown' | 'json');
        return okResponse({
          format,
          content,
          contentLength: content.length,
        });
      } catch (err) { return errResponse(err); }
    }
  );

  // ── 工具 14：重新生成回覆 ──────────────────────────────────────────────────
  server.tool(
    'chatgpt_regenerate',
    '重新生成 ChatGPT 最後一次的回覆。',
    {},
    async () => {
      try {
        const r = await client.regenerate();
        return okResponse({
          conversationId: r.conversationId,
          answer: r.answerText,
          message: '✅ 回覆已重新生成',
        });
      } catch (err) { return errResponse(err); }
    }
  );
}
