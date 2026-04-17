import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { CookieJar } from '../src/cookies.js';

const SAMPLE_COOKIES = [
  {
    name: '__Secure-next-auth.session-token',
    value: 'eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0',
    domain: '.chatgpt.com',
    path: '/',
    secure: true,
    httpOnly: true,
    expirationDate: Math.floor(Date.now() / 1000) + 3600,
  },
  {
    name: 'cf_clearance',
    value: 'cf_clearance_value',
    domain: '.chatgpt.com',
    path: '/',
    secure: true,
    httpOnly: false,
    expirationDate: Math.floor(Date.now() / 1000) + 3600,
  },
];

describe('CookieJar', () => {
  let tmpFile: string;

  beforeEach(() => {
    tmpFile = path.join(os.tmpdir(), `test-cookies-${Date.now()}.json`);
  });

  afterEach(() => {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it('loads cookies from a JSON file', () => {
    fs.writeFileSync(tmpFile, JSON.stringify(SAMPLE_COOKIES));
    const jar = CookieJar.fromFile(tmpFile);
    expect(jar.count()).toBe(2);
  });

  it('throws when file does not exist', () => {
    expect(() => CookieJar.fromFile('/nonexistent/path.json')).toThrow();
  });

  it('hasRequiredCookies returns true when session token present', () => {
    fs.writeFileSync(tmpFile, JSON.stringify(SAMPLE_COOKIES));
    const jar = CookieJar.fromFile(tmpFile);
    expect(jar.hasRequiredCookies()).toBe(true);
  });

  it('hasRequiredCookies returns false when required cookies missing', () => {
    const minimal = [{ name: 'ajs_anonymous_id', value: 'some-id', domain: '.chatgpt.com', path: '/' }];
    fs.writeFileSync(tmpFile, JSON.stringify(minimal));
    const jar = CookieJar.fromFile(tmpFile);
    expect(jar.hasRequiredCookies()).toBe(false);
  });

  it('getCookie returns value for named cookie', () => {
    fs.writeFileSync(tmpFile, JSON.stringify(SAMPLE_COOKIES));
    const jar = CookieJar.fromFile(tmpFile);
    expect(jar.getCookie('cf_clearance')).toBe('cf_clearance_value');
  });

  it('getCookie returns undefined for missing cookie', () => {
    fs.writeFileSync(tmpFile, JSON.stringify(SAMPLE_COOKIES));
    const jar = CookieJar.fromFile(tmpFile);
    expect(jar.getCookie('NONEXISTENT')).toBeUndefined();
  });

  it('toPlaywrightCookies returns correctly shaped objects', () => {
    fs.writeFileSync(tmpFile, JSON.stringify(SAMPLE_COOKIES));
    const jar = CookieJar.fromFile(tmpFile);
    const pw = jar.toPlaywrightCookies();
    expect(pw).toHaveLength(2);
    expect(pw[0]).toMatchObject({
      name: '__Secure-next-auth.session-token',
      sameSite: 'None',
    });
  });
});
