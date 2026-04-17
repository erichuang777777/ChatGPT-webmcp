// src/chatgpt-client.ts — ChatGPT Web browser automation client
import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { CookieJar } from './cookies.js';
import { ChatGPTAuthError, ChatGPTNetworkError } from './errors.js';
import { log } from './logger.js';
import { getTimeoutForModel } from './timeout-config.js';
import type {
  ChatOptions,
  ConversationResult,
  AuthStatus,
  ConversationMessage,
  ConversationInfo,
  ModelName,
  UploadResult,
  ThinkLongerResult,
  DeepResearchResult,
} from './types.js';

const MODEL_URL_MAP: Record<ModelName, string> = {
  auto: 'auto',
  'gpt-4o': 'gpt-4o',
  'gpt-4o-mini': 'gpt-4o-mini',
  o3: 'o3',
  'o3-mini': 'o3-mini',
  o1: 'o1',
  'o1-mini': 'o1-mini',
  'gpt-4.5': 'gpt-4-5',
};

export class ChatGPTClient {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private cookiesPath: string;
  private initializedAt = 0;

  constructor(cookiesPath: string) {
    const jar = CookieJar.fromFile(cookiesPath);
    if (!jar.hasRequiredCookies()) {
      throw new ChatGPTAuthError(
        'Cookie 文件缺少必要的 OpenAI Session Cookies。請執行 npm run login 重新登入。'
      );
    }
    this.cookiesPath = cookiesPath;
  }

  async initialize(): Promise<void> {
    await this.ensureBrowser();
  }

  private async ensureBrowser(): Promise<Page> {
    if (this.page && !this.page.isClosed()) {
      return this.page;
    }

    log('啟動 Playwright 瀏覽器...');
    const jar = CookieJar.fromFile(this.cookiesPath);
    const playwrightCookies = jar.toPlaywrightCookies();

    this.browser = await chromium.launch({
      headless: true,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox',
      ],
    });

    this.context = await this.browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    });

    await this.context.addCookies(playwrightCookies);
    this.page = await this.context.newPage();

    log('導航到 ChatGPT...');
    try {
      await this.page.goto('https://chatgpt.com', {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      });
    } catch (err) {
      await this.cleanup();
      throw new ChatGPTNetworkError(
        `無法連接到 chatgpt.com：${err instanceof Error ? err.message : String(err)}`
      );
    }

    const currentUrl = this.page.url();
    if (currentUrl.includes('auth.openai.com') || currentUrl.includes('/auth/login')) {
      await this.cleanup();
      throw new ChatGPTAuthError('Cookie 無效或已過期：被重導向到登入頁。請執行 npm run login。');
    }

    this.initializedAt = Date.now();
    log('ChatGPT 頁面載入成功');
    return this.page;
  }

  async checkAuth(): Promise<AuthStatus> {
    try {
      const page = await this.ensureBrowser();
      const currentUrl = page.url();
      const isOnChatGPT = currentUrl.includes('chatgpt.com') &&
        !currentUrl.includes('login') &&
        !currentUrl.includes('auth');

      let userId = '';
      try {
        userId = await page.evaluate(() => {
          const bodyText = document.body?.textContent ?? '';
          return bodyText.includes('New chat') || bodyText.includes('ChatGPT') ? 'authenticated' : '';
        });
      } catch { /* ignore */ }

      return {
        authenticated: isOnChatGPT && !!userId,
        userId: userId || 'anonymous',
        sessionAgeMs: this.initializedAt ? Date.now() - this.initializedAt : 0,
      };
    } catch {
      return { authenticated: false, userId: '' };
    }
  }

  async selectModel(model: ModelName): Promise<void> {
    const page = await this.ensureBrowser();
    const urlModel = MODEL_URL_MAP[model];
    log(`切換模型至：${model}`);

    try {
      await page.goto(`https://chatgpt.com/?model=${urlModel}`, {
        waitUntil: 'domcontentloaded',
        timeout: 15_000,
      });
      await page.waitForTimeout(500);
    } catch (err) {
      throw new ChatGPTNetworkError(`無法切換模型：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async getModel(): Promise<string> {
    const page = await this.ensureBrowser();
    const currentUrl = page.url();

    // Try to get from URL parameter
    const urlMatch = currentUrl.match(/\?model=([^&]+)/);
    if (urlMatch) {
      return urlMatch[1];
    }

    // Fallback: try to read from page text
    try {
      return await page.evaluate(() => {
        const text = document.body?.textContent ?? '';
        if (text.includes('GPT-4')) return 'gpt-4o';
        if (text.includes('O3')) return 'o3';
        if (text.includes('O1')) return 'o1';
        return 'auto';
      });
    } catch {
      return 'auto';
    }
  }

  async newChat(): Promise<void> {
    const page = await this.ensureBrowser();
    log('建立新對話...');

    try {
      // Try to find and click "New chat" button
      const selectors = [
        '[data-testid="create-new-chat-button"]',
        'button:has-text("New chat")',
        '[data-testid="new-chat-button"]',
      ];

      let clicked = false;
      for (const selector of selectors) {
        try {
          const btn = page.locator(selector).first();
          if (await btn.isVisible({ timeout: 5_000 })) {
            await btn.click();
            clicked = true;
            break;
          }
        } catch { /* try next selector */ }
      }

      if (!clicked) {
        // Fallback: navigate to base URL
        await page.goto('https://chatgpt.com', { waitUntil: 'domcontentloaded' });
      }

      await page.waitForTimeout(1000);
    } catch (err) {
      throw new ChatGPTNetworkError(`無法建立新對話：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async chat(options: ChatOptions): Promise<ConversationResult> {
    const page = await this.ensureBrowser();

    // Switch model if specified
    if (options.model) {
      await this.selectModel(options.model);
    }

    if (options.conversationId) {
      log(`繼續對話：${options.conversationId}`);
      await page.goto(`https://chatgpt.com/c/${options.conversationId}`, {
        waitUntil: 'domcontentloaded',
        timeout: 15_000,
      });
    }

    // Detect if web search should be enabled
    const message = options.message;
    const enableSearch = options.enableSearch ?? this.shouldEnableSearch(message);
    if (enableSearch) {
      log('啟用網頁搜尋...');
      // Could add logic to click web search toggle here if needed
    }

    // Wait for the composer textarea
    const composerSelector = '#prompt-textarea, textarea[data-id="root"], [contenteditable="true"][data-virtualkeyboard="true"]';
    try {
      await page.waitForSelector(composerSelector, { timeout: 15_000 });
    } catch {
      throw new ChatGPTNetworkError('找不到 ChatGPT 輸入框，頁面結構可能已變更。');
    }

    await page.click(composerSelector);
    await page.keyboard.type(message, { delay: 10 });
    await page.keyboard.press('Enter');

    log('訊息已送出，等待回覆...');

    const timeout = getTimeoutForModel(options.model);

    // Wait for the send button to disappear (streaming complete) or a stop button
    try {
      await page.waitForFunction(() => {
        const stopBtn = document.querySelector('[data-testid="stop-button"]');
        return !stopBtn;
      }, { timeout, polling: 1000 });
    } catch {
      log('警告：等待回覆超時，嘗試擷取目前內容');
    }

    // Extra wait for final render
    await page.waitForTimeout(1000);

    const answerText = await page.evaluate(() => {
      const messages = document.querySelectorAll('[data-message-author-role="assistant"]');
      const last = messages[messages.length - 1];
      return last?.textContent?.trim() ?? '';
    });

    const convMatch = page.url().match(/\/c\/([a-z0-9-]+)/);
    const conversationId = convMatch?.[1] ?? '';

    return {
      conversationId,
      answerText,
    };
  }

  async getConversation(): Promise<ConversationMessage[]> {
    const page = await this.ensureBrowser();
    log('擷取對話內容...');

    try {
      return await page.evaluate(() => {
        const messages: ConversationMessage[] = [];
        const messageElements = document.querySelectorAll('[data-message-author-role]');

        messageElements.forEach((el) => {
          const role = el.getAttribute('data-message-author-role');
          const content = el.textContent?.trim();
          if (role && content) {
            messages.push({
              role: role as 'user' | 'assistant',
              content,
            });
          }
        });

        return messages;
      });
    } catch (err) {
      throw new ChatGPTNetworkError(`無法擷取對話：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async listConversations(): Promise<ConversationInfo[]> {
    const page = await this.ensureBrowser();
    log('列出對話清單...');

    try {
      return await page.evaluate(() => {
        const conversations: ConversationInfo[] = [];
        const links = document.querySelectorAll('nav a[href^="/c/"]');

        links.forEach((link) => {
          const href = link.getAttribute('href');
          const title = link.textContent?.trim();
          if (href && title) {
            const conversationId = href.replace('/c/', '');
            conversations.push({ conversationId, title });
          }
        });

        return conversations;
      });
    } catch (err) {
      throw new ChatGPTNetworkError(`無法列出對話：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async switchConversation(conversationId: string): Promise<void> {
    const page = await this.ensureBrowser();
    log(`切換到對話：${conversationId}`);

    try {
      await page.goto(`https://chatgpt.com/c/${conversationId}`, {
        waitUntil: 'domcontentloaded',
        timeout: 15_000,
      });
    } catch (err) {
      throw new ChatGPTNetworkError(`無法切換對話：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async deleteConversation(conversationId: string): Promise<void> {
    const page = await this.ensureBrowser();
    log(`刪除對話：${conversationId}`);

    try {
      // Navigate to conversation first
      await page.goto(`https://chatgpt.com/c/${conversationId}`, {
        waitUntil: 'domcontentloaded',
        timeout: 10_000,
      });

      // Try to find and click delete button
      const deleteSelectors = [
        'button[aria-label*="Delete"]',
        'button:has-text("Delete")',
        '[data-testid="delete-button"]',
      ];

      for (const selector of deleteSelectors) {
        try {
          const btn = page.locator(selector).first();
          if (await btn.isVisible({ timeout: 3_000 })) {
            await btn.click();
            await page.waitForTimeout(500);
            return;
          }
        } catch { /* try next selector */ }
      }

      log('警告：找不到刪除按鈕');
    } catch (err) {
      throw new ChatGPTNetworkError(`無法刪除對話：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async exportConversation(format: 'markdown' | 'json' = 'markdown'): Promise<string> {
    const messages = await this.getConversation();

    if (format === 'json') {
      return JSON.stringify(messages, null, 2);
    }

    // Markdown format
    let markdown = '';
    messages.forEach((msg) => {
      const prefix = msg.role === 'user' ? '**You:**' : '**Assistant:**';
      markdown += `${prefix}\n${msg.content}\n\n`;
    });

    return markdown;
  }

  async regenerate(): Promise<ConversationResult> {
    const page = await this.ensureBrowser();
    log('重新生成回覆...');

    try {
      const regenerateSelectors = [
        'button[aria-label*="Regenerate"]',
        'button:has-text("Regenerate")',
        '[data-testid="regenerate-button"]',
      ];

      let clicked = false;
      for (const selector of regenerateSelectors) {
        try {
          const btn = page.locator(selector).first();
          if (await btn.isVisible({ timeout: 3_000 })) {
            await btn.click();
            clicked = true;
            break;
          }
        } catch { /* try next selector */ }
      }

      if (!clicked) {
        throw new ChatGPTNetworkError('找不到重新生成按鈕');
      }

      // Wait for response
      await page.waitForTimeout(2000);
      await page.waitForFunction(() => {
        const stopBtn = document.querySelector('[data-testid="stop-button"]');
        return !stopBtn;
      }, { timeout: 120_000, polling: 1000 });

      const answerText = await page.evaluate(() => {
        const messages = document.querySelectorAll('[data-message-author-role="assistant"]');
        const last = messages[messages.length - 1];
        return last?.textContent?.trim() ?? '';
      });

      const convMatch = page.url().match(/\/c\/([a-z0-9-]+)/);
      const conversationId = convMatch?.[1] ?? '';

      return { conversationId, answerText };
    } catch (err) {
      throw new ChatGPTNetworkError(`無法重新生成：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async uploadFile(filePath: string): Promise<UploadResult> {
    const page = await this.ensureBrowser();
    log(`上傳檔案：${filePath}`);

    try {
      const fileInput = page.locator('input[type="file"]').first();

      if (!(await fileInput.isVisible({ timeout: 3_000 }).catch(() => false))) {
        return { success: false, message: '找不到檔案上傳輸入框' };
      }

      await fileInput.setInputFiles(filePath);
      await page.waitForTimeout(1000);

      return { success: true, message: '檔案上傳成功' };
    } catch (err) {
      return {
        success: false,
        message: `無法上傳檔案：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  async enableThinkLonger(): Promise<ThinkLongerResult> {
    log('啟用深度思考模式...');

    try {
      // Think Longer is implemented via o1 or o3 model selection
      await this.selectModel('o1');
      return {
        success: true,
        model: 'o1',
        message: '深度思考模式已啟用（使用 o1 模型）',
      };
    } catch (err) {
      return {
        success: false,
        model: '',
        message: `無法啟用深度思考模式：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  async enableDeepResearch(): Promise<DeepResearchResult> {
    const page = await this.ensureBrowser();
    log('啟用深度研究模式...');

    try {
      // Try to find and click the attachment/paperclip button
      const attachmentSelectors = [
        'button[aria-label*="Attach"]',
        'button[aria-label="Attach files"]',
        'button:has(svg.icon-paperclip)',
        'button:has(svg[data-testid="attachment-icon"])',
      ];

      let attachmentClicked = false;
      for (const selector of attachmentSelectors) {
        try {
          const btn = page.locator(selector).first();
          if (await btn.isVisible({ timeout: 3_000 })) {
            await btn.click();
            attachmentClicked = true;
            break;
          }
        } catch { /* try next selector */ }
      }

      if (!attachmentClicked) {
        return { success: false, message: '找不到附件按鈕' };
      }

      await page.waitForTimeout(500);

      // Look for "Deep research" option
      const deepResearchSelectors = [
        'text="Deep research"',
        'div:text-is("Deep research")',
        'button:has-text("Deep research")',
        '*:text-is("Deep research")',
      ];

      let deepResearchClicked = false;
      for (const selector of deepResearchSelectors) {
        try {
          const option = page.locator(selector).first();
          if (await option.isVisible({ timeout: 3_000 })) {
            await option.click();
            deepResearchClicked = true;
            break;
          }
        } catch { /* try next selector */ }
      }

      if (!deepResearchClicked) {
        return { success: false, message: '找不到深度研究選項' };
      }

      return { success: true, message: '深度研究模式已啟用' };
    } catch (err) {
      return {
        success: false,
        message: `無法啟用深度研究：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  private shouldEnableSearch(message: string): boolean {
    const keywords = ['latest', 'current', 'recent', '2025', '2024', 'research', 'news', 'update'];
    return keywords.some((kw) => message.toLowerCase().includes(kw));
  }

  async cleanup(): Promise<void> {
    try {
      if (this.page && !this.page.isClosed()) await this.page.close().catch(() => {});
      if (this.context) await this.context.close().catch(() => {});
      if (this.browser) await this.browser.close().catch(() => {});
    } catch { /* ignore */ }
    this.page = null;
    this.context = null;
    this.browser = null;
  }
}
