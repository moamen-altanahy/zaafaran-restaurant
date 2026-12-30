// The demo cookie is the only thing that separates a visitor's sandbox from the shop's own rows.
import * as demo from '../src/lib/demo';

function req(cookie?: string) {
  return { headers: cookie ? { cookie } : {} } as any;
}

function res() {
  const headers: Record<string, any> = {};
  return {
    headers,
    getHeader(k: string) { return headers[k.toLowerCase()]; },
    setHeader(k: string, v: any) { headers[k.toLowerCase()] = v; },
  } as any;
}

test('a well-formed demo cookie is read back', () => {
  const id = 'a'.repeat(20);
  expect(demo.read(req(`other=1; ${demo.COOKIE}=${id}`))).toBe(id);
});

test('a made-up or truncated cookie is refused', () => {
  expect(demo.read(req(`${demo.COOKIE}=not-a-real-id`))).toBe(null);
  expect(demo.read(req(`${demo.COOKIE}=abc`))).toBe(null);
  expect(demo.read(req(''))).toBe(null);
});

test('starting a session sets an http-only cookie, leaving clears it', () => {
  const id = 'b'.repeat(20);
  const a = res();
  demo.setCookie(a, id);
  const set = a.headers['set-cookie'].join(';');
  expect(set).toContain(`${demo.COOKIE}=${id}`);
  expect(set).toContain('HttpOnly');
  expect(set).toContain('SameSite=Lax');
  const b = res();
  demo.setCookie(b, null);
  expect(b.headers['set-cookie'].join(';')).toContain('Max-Age=0');
});

test('the session is short-lived and its ordering is capped', () => {
  expect(demo.TTL_MINUTES).toBeLessThanOrEqual(240);
  expect(demo.MAX_ORDERS).toBeGreaterThan(0);
  expect(demo.MAX_ORDERS).toBeLessThanOrEqual(50);
});
