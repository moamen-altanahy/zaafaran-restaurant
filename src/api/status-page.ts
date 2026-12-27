'use strict';
// GET /status - the status page, rendered here so it answers as a page on the deployed host.
import { render } from '../status/status-page';
import type { ApiRequest, ApiResponse } from '../lib/hardening';

const CFG = {
  nameEn: 'Zaafaran Restaurant', nameAr: 'مطعم زعفران',
  repo: 'https://github.com/moamen-altanahy/zaafaran-restaurant',
  live: 'https://zaafaran-restaurant.vercel.app',
  staging: process.env.STAGING_URL || '',
  dataPath: '/api/menu',
  cacheText: "cache: HTTP 60 s with stale-while-revalidate on the read endpoints",
  auditText: "staff key on the kitchen routes, write rate limit",
  seedQuery: 'select count(*)::int as n from dishes',
};

export = async (req: ApiRequest, res: ApiResponse) => {
  try {
    const html = await render(CFG);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(html);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('status page failed: ' + String((e as Error)?.message || e));
  }
};
