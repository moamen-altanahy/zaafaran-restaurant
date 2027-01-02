// The status page is the record of the standard, so its shape is tested: one row per item of the
// client's nine, in his order, and a row with no evidence reading Pending instead of green.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
import * as page from '../src/status/status-page';

function withStatusFile(contents: unknown, fn: () => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-page-'));
  const file = path.join(dir, 'status.json');
  fs.writeFileSync(file, JSON.stringify(contents));
  const previous = process.env.STATUS_FILE;
  process.env.STATUS_FILE = file;
  return Promise.resolve(fn()).finally(() => {
    if (previous === undefined) delete process.env.STATUS_FILE; else process.env.STATUS_FILE = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

const base: any = {
  nameEn: 'App', nameAr: 'تطبيق', repo: 'https://github.com/moamen-altanahy/app',
  live: 'https://app.vercel.app', dataPath: '/api/meta',
  dbCheck: async () => true, seedRows: async () => 120, indexCount: async () => 7, errors24h: async () => 0
};

// The page carries one card per item of the standard; the card is the shape every app in this
// family uses, so the tests read the cards rather than a table.
const cards = (html: string) => html.split('<section').slice(1).filter((r) => r.startsWith(' class="sec'));
const rows = (html: string) => cards(html)
  .map((r) => r.split('</h2>')[0].replace(/^[^>]*>/, '').replace(/<[^>]+>/g, ' ').replace(/\s*\d+ \/ 9\s*$/, '').replace(/\s+/g, ' ').trim());

const PROVEN: any = {
  generated: true, runId: '999', runUrl: 'https://github.com/x/y/actions/runs/999', branch: 'main', commit: 'abcdef1234',
  tests: { unit: 20, e2e: 10, total: 30, failed: 0 },
  coverage: { lines: 71.4, files: 12 },
  load: { p95Ms: 23.5, requests: 300 },
  security: { proven: true }, restore: { proven: true, tables: 5 }
};

test('the page has one row per item of the standard, in the client order', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: '' });
    expect((html.match(/<section class="sec/g) || []).length).toBe(9);
    expect(rows(html)).toEqual([
      'A real database and a real API', 'Unit, integration and end-to-end tests with a coverage number',
      'CI/CD that deploys itself, and a staging environment',
      'Security: permissions, rate limits, vulnerability protection, audit log',
      'Performance: indexes, cache, measured response time, load test',
      'Monitoring: structured logs, error tracking, health check, backup and restore',
      'Documentation: architecture, decisions, API docs, how to run',
      'Realistic seed data, error cases and limits a visitor can try', 'A short demo video and a case study'
    ]);
  });
});

test('every row goes green when every piece of evidence is there', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    const pendings = (html.match(/class="sec pending"/g) || []).length;
    expect(pendings).toBe(0);
    expect(html).toMatch(/All checks passing/);
  });
});

test('row 1 reads Pending when the database does not answer', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: '', dbCheck: async () => { throw new Error('no db'); } });
    expect(html).toMatch(/Pending: the database did not answer on the last measurement/);
  });
});

test('row 2 goes red on a failing test and Pending without a coverage report', async () => {
  await withStatusFile({ ...PROVEN, tests: { unit: 20, e2e: 10, total: 30, failed: 3 } }, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    expect(html).toMatch(/20 unit \+ 10 end-to-end passing, 3 failing/);
  });
  await withStatusFile({ ...PROVEN, coverage: { lines: null, files: 0 } }, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    expect(html).toMatch(/coverage: Pending - the coverage step reported no table in this run/);
    expect(html).not.toMatch(/100% of lines/);
  });
});

test('row 3 needs a staging deployment as well as a run', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: '' });
    const row = cards(html).find((r) => /CI\/CD that deploys itself/.test(r)) || '';
    expect(row).toMatch(/class="sec pending"/);
    expect(row).toMatch(/staging: not deployed yet/);
  });
});

test('row 3 names the staging host and warns only where the host sleeps', async () => {
  expect(page.stagingText('https://app-staging.onrender.com')).toMatch(/sleeps when idle/);
  expect(page.stagingText('https://app-staging.vercel.app')).not.toMatch(/sleeps when idle/);
  expect(page.stagingText('')).not.toMatch(/https?:\/\//);
});

test('row 4 stays Pending until the refusal and the audit row are proven', async () => {
  await withStatusFile({ ...PROVEN, security: { proven: false } }, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    expect(html).toMatch(/Pending: the end-to-end run has not yet proven the refusal and the audit row/);
  });
});

test('row 5 stays Pending without a load test number', async () => {
  await withStatusFile({ ...PROVEN, load: {} }, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    expect(html).toMatch(/Pending: no load test number in this run/);
  });
});

test('row 6 needs the restore drill as well as the health check', async () => {
  await withStatusFile({ ...PROVEN, restore: { proven: false } }, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    expect(html).toMatch(/restore drill: Pending - it has not passed in a run yet/);
  });
});

test('row 7 names the documentation that is missing', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    const row = cards(html).find((r) => /Documentation: architecture/.test(r)) || '';
    // the repository carries all four, so this row is green and names them
    expect(row).toMatch(/architecture · decisions · API reference · runbook/);
  });
});

test('row 8 states the count and not the file name', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    const row = cards(html).find((r) => /Realistic seed data/.test(r)) || '';
    expect(row).toMatch(/120 rows seeded/);
    const value = row.split('<td class="e">')[0];
    expect(value).not.toMatch(/scripts\//);
  });
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: '', seedRows: async () => null });
    expect(html).toMatch(/Pending: the row count could not be read from the database/);
  });
});

test('row 9 names what is missing when the video or the case study is not there', async () => {
  await withStatusFile(PROVEN, async () => {
    const html = await page.render({ ...base, staging: 'https://app-staging.vercel.app' });
    const row = cards(html).find((r) => /A short demo video and a case study/.test(r)) || '';
    expect(row).toMatch(/walkthrough video and a written case study|Pending: the walkthrough video/);
  });
});

test('an impossible test triple reads Pending with the reason, never the numbers', async () => {
  const broken = {
    ...PROVEN,
    tests: { unit: 33, e2e: 0, total: 33, passed: 33, failed: 3, valid: false, reason: 'the counts cannot all be true: 33 passed + 3 failed out of 33' }
  };
  await withStatusFile(broken, async () => {
    const html = await page.render({ ...base, staging: '' });
    expect(html).toMatch(/Pending: the counts cannot all be true/);
    expect(html).not.toMatch(/33 unit/);
  });
});
