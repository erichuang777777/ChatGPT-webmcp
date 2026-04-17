#!/usr/bin/env tsx
// test/smoke.ts — Smoke test: verify basic module imports and MCP server instantiation
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CookieJar } from '../src/cookies.js';
import { ChatGPTError, ChatGPTAuthError, ChatGPTNetworkError } from '../src/errors.js';
import { log } from '../src/logger.js';
import { getRequiredCookieNames, validateCookies } from '../src/cookie-export.js';

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    process.stderr.write(`  ✓ ${msg}\n`);
    passed++;
  } else {
    process.stderr.write(`  ✗ ${msg}\n`);
    failed++;
  }
}

process.stderr.write('Smoke tests\n');

// logger
log('smoke test log call');
assert(true, 'log() does not throw');

// errors
assert(new ChatGPTError('x') instanceof Error, 'ChatGPTError instanceof Error');
assert(new ChatGPTAuthError('x') instanceof ChatGPTError, 'ChatGPTAuthError instanceof ChatGPTError');
assert(new ChatGPTNetworkError('x', 503).statusCode === 503, 'ChatGPTNetworkError.statusCode');

// cookie-export helpers
const names = getRequiredCookieNames();
assert(names.has('__Secure-next-auth.session-token'), 'getRequiredCookieNames includes session-token');
assert(validateCookies(new Set(['__Secure-next-auth.session-token'])), 'validateCookies true for session-token');
assert(!validateCookies(new Set(['ajs_anonymous_id'])), 'validateCookies false for anonymous id only');

// MCP server instantiation
const server = new McpServer({ name: 'chatgpt-web-mcp', version: '1.0.0' });
assert(!!server, 'McpServer instantiates without error');

// CookieJar throws on missing file
let threw = false;
try { CookieJar.fromFile('/no/such/file.json'); } catch { threw = true; }
assert(threw, 'CookieJar.fromFile throws on missing file');

process.stderr.write(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
