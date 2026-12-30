import { readFileSync } from 'node:fs';

// The UI is a browser script, not a module, so the helper is read out of the source and run here.
const source = readFileSync('src/ui.ts', 'utf8');

test('the kitchen board escapes what the customer typed', () => {
  expect(source).toContain('${esc(o.customer_name)}');
  expect(source).toContain('${esc(o.phone)}');
});

test('esc turns markup into harmless text', () => {
  const body = /replace\((\/\[.*?\]\/g), \(c\) => (.*?)\);/.exec(source);
  expect(body).not.toBeNull();
  const esc = new Function('v', `return String(v ?? '').replace(${body![1]}, (c) => ${body![2]});`);
  expect(esc('<img src=x onerror=alert(1)>')).toBe('&#60;img src=x onerror=alert(1)&#62;');
});
