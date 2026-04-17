import { describe, it, expect } from 'vitest';
import { ChatGPTError, ChatGPTAuthError, ChatGPTNetworkError } from '../src/errors.js';

describe('ChatGPTError', () => {
  it('sets message and name', () => {
    const err = new ChatGPTError('base error');
    expect(err.message).toBe('base error');
    expect(err.name).toBe('ChatGPTError');
    expect(err).toBeInstanceOf(Error);
  });
});

describe('ChatGPTAuthError', () => {
  it('sets message and name', () => {
    const err = new ChatGPTAuthError('auth failed');
    expect(err.message).toBe('auth failed');
    expect(err.name).toBe('ChatGPTAuthError');
    expect(err).toBeInstanceOf(ChatGPTError);
  });
});

describe('ChatGPTNetworkError', () => {
  it('sets message and name without statusCode', () => {
    const err = new ChatGPTNetworkError('network error');
    expect(err.message).toBe('network error');
    expect(err.name).toBe('ChatGPTNetworkError');
    expect(err.statusCode).toBeUndefined();
    expect(err).toBeInstanceOf(ChatGPTError);
  });

  it('sets statusCode when provided', () => {
    const err = new ChatGPTNetworkError('not found', 404);
    expect(err.statusCode).toBe(404);
  });
});
