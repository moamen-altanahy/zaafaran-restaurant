// The TypeScript source lives in src/ and compiles to dist/. This copies the compiled files to
// the paths the app, the tests and the host already use: lib/, api/, status/, ui.js, server.js.
// Keeping the output paths identical is what lets the source become TypeScript without touching
// the deployed routing, the static assets or the CI commands.
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

const copies = [
  ['dist/lib', 'lib'],
  ['dist/api', 'api'],
  ['dist/status', 'status'],
  ['dist/ui.js', 'ui.js'],
  ['dist/dashboard.js', 'dashboard.js'],
  ['dist/track-page.js', 'track-page.js'],
  ['dist/server.js', 'server.js'],
];

for (const [from, to] of copies) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to.endsWith('.js') ? dirname(to) : to, { recursive: true });
  cpSync(from, to, { recursive: true });
}
// The host serves static files out of public/, so the status record the portfolio reads has to be
// in there as well: the function builds it, but /status.json is answered from the static output.
mkdirSync('public', { recursive: true });
if (existsSync('status.json')) copyFileSync('status.json', 'public/status.json');

console.log('copied the compiled output to lib/, api/, status/, ui.js, server.js, public/status.json');
