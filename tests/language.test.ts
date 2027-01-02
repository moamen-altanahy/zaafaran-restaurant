import handler = require('../src/api/index');

// The page opens in English and the switch beside it brings the Arabic back, so the function has to
// serve the layer the page loads. These tests are the ones that fail if it stops being served.
interface RawRes {
  headers: Record<string, string>;
  statusCode: number;
  body: string;
  setHeader(k: string, v: string): void;
  end(b?: string | Buffer): void;
}

function rawRes(): RawRes {
  const headers: Record<string, string> = {};
  return {
    headers,
    statusCode: 0,
    body: '',
    setHeader(k: string, v: string) { headers[k.toLowerCase()] = v; },
    end(b?: string | Buffer) { this.body = b ? String(b) : ''; },
  };
}

function req(url: string): any {
  return { method: 'GET', url, headers: {}, socket: { remoteAddress: '10.0.0.3' } };
}

test('the language layer is served as a script', async () => {
  const res = rawRes();
  await handler(req('/lang.js'), res as any);
  expect(res.statusCode).toBe(200);
  expect(res.headers['content-type']).toContain('javascript');
  expect(res.body).toContain('lang-toggle');
});

test('the layer carries the English the page switches to', async () => {
  const res = rawRes();
  await handler(req('/lang.js'), res as any);
  expect(res.body).toContain('zaafaran_lang');
  expect(res.body).toContain('Add to cart');
  expect(res.body).toContain('Track your order');
});

test('the page loads the layer before its own script', async () => {
  const res = rawRes();
  await handler(req('/'), res as any);
  expect(res.statusCode).toBe(200);
  const layer = res.body.indexOf('lang.js');
  const app = res.body.indexOf('ui.js');
  expect(layer).toBeGreaterThan(-1);
  expect(app).toBeGreaterThan(layer);
});
