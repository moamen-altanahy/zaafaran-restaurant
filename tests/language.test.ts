import * as fs from 'node:fs';
import * as path from 'node:path';

// The page opens in English and the switch beside it brings the Arabic back, so the layer has to be
// in the repo, in the page, and reachable on the deployed route. These tests fail if any of that
// drifts. They read the files rather than call the handler, because the handler resolves its static
// files from the compiled directory and these tests run against the source tree.
const root = path.join(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

test('the layer is in the repo and carries the English the page switches to', () => {
  const layer = read('lang.js');
  expect(layer).toContain('lang-toggle');
  expect(layer).toContain('zaafaran_lang');
  expect(layer).toContain('Add to cart');
  expect(layer).toContain('Track your order');
});

test('the layer leaves the menu its own words', () => {
  const layer = read('lang.js');
  expect(layer).toContain('/api/menu');
  expect(layer).toContain('data-raw');
});

test('the page loads the layer before its own script', () => {
  const page = read('index.html');
  const layer = page.indexOf('lang.js');
  const app = page.indexOf('ui.js');
  expect(layer).toBeGreaterThan(-1);
  expect(app).toBeGreaterThan(layer);
});

test('the deployed route reaches the function, and the file is in the bundle', () => {
  const config = JSON.parse(read('vercel.json'));
  const routes = (config.rewrites || []).map((r: { source: string; destination: string }) => r.source);
  expect(routes).toContain('/lang.js');
  const bundle = config.functions['api/index.js'].includeFiles as string;
  expect(bundle).toContain('lang.js');
});

test('the compiled handler serves it the way it serves the app script', () => {
  const compiled = read('api/index.js');
  expect(compiled).toContain("'/lang.js': ['lang.js', 'application/javascript; charset=utf-8']");
  expect(compiled).toContain("'/ui.js': ['ui.js', 'application/javascript; charset=utf-8']");
});
