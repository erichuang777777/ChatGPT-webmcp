// src/chatgpt-client.ts — ChatGPT Web browser automation client
import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { CookieJar } from './cookies.js';
import { ChatGPTAuthError, ChatGPTNetworkError } from './errors.js';
import { log } from './logger.js';

export interface ChatOptions {
  message: string;
  conversationId?: string;
}

export interface ConversationResult {
  conversationId: string;
  answerText: string;
}

export interface AuthStatus {
  authenticated: boolean;
  userId: string;
  sessionAgeMs?: number;
}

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
        'Cookie 文件缺少必要的 OpenAI Session Cookies。請執行 node dist/index.js setup 重新登入。'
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
      throw new ChatGPTAuthError('Cookie 無效或已過期：被重導向到登入頁。請重新執行 setup。');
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

  async chat(options: ChatOptions): Promise<ConversationResult> {
    const page = await this.ensureBrowser();

    if (options.conversationId) {
      log(`繼續對話：${options.conversationId}`);
      await page.goto(`https://chatgpt.com/c/${options.conversationId}`, {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      });
    }

    // Wait for the composer textarea
    const composerSelector = '#prompt-textarea, textarea[data-id="root"], [contenteditable="true"][data-virtualkeyboard="true"]';
    try {
      await page.waitForSelector(composerSelector, { timeout: 15_000 });
    } catch {
      throw new ChatGPTNetworkError('找不到 ChatGPT 輸入框，頁面結構可能已變更。');
    }

    await page.click(composerSelector);
    await page.keyboard.type(options.message, { delay: 10 });
    await page.keyboard.press('Enter');

    log('訊息已送出，等待回覆...');

    // Wait for the send button to disappear (streaming complete) or a stop button
    try {
      await page.waitForFunction(() => {
        const stopBtn = document.querySelector('[data-testid="stop-button"]');
        return !stopBtn;
      }, { timeout: 120_000, polling: 1000 });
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
