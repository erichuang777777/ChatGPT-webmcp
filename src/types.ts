// Shared types for chatgpt-web-mcp
export type ModelName = 'auto' | 'gpt-4o' | 'gpt-4o-mini' | 'o3' | 'o3-mini' | 'o1' | 'o1-mini' | 'gpt-4.5';

export interface ChatOptions {
  message: string;
  conversationId?: string;
  model?: ModelName;
  enableSearch?: boolean;
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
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

export interface ConversationInfo {
  conversationId: string;
  title: string;
}

export interface ExportFormat {
  format: 'markdown' | 'json';
}

export interface UploadResult {
  success: boolean;
  message: string;
}

export interface ThinkLongerResult {
  success: boolean;
  model: string;
  message: string;
}

export interface DeepResearchResult {
  success: boolean;
  message: string;
}
