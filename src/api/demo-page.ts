'use strict';
// GET /demo - the guided demo, served from the app so it needs no static hosting.
import { page as renderPage } from '../status/demo-page';
import type { ApiRequest, ApiResponse } from '../lib/hardening';

export = async (req: ApiRequest, res: ApiResponse) => {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(renderPage({
    name: 'Zaafaran Restaurant',
    nameAr: 'مطعم زعفران - عرض تجريبي موجّه',
    repo: 'https://github.com/moamen-altanahy/zaafaran-restaurant'
  }));
};
