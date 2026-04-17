// src/errors.ts

export class ChatGPTError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatGPTError';
  }
}

/** Cookie 無效或 Session 已過期 */
export class ChatGPTAuthError extends ChatGPTError {
  constructor(message: string) {
    super(message);
    this.name = 'ChatGPTAuthError';
  }
}

/** 網路問題、HTTP 錯誤 */
export class ChatGPTNetworkError extends ChatGPTError {
  constructor(message: string, public readonly statusCode?: number) {
    super(message);
    this.name = 'ChatGPTNetworkError';
  }
}

/** 操作超時 */
export class ChatGPTTimeoutError extends ChatGPTError {
  constructor(message: string) {
    super(message);
    this.name = 'ChatGPTTimeoutError';
  }
}
