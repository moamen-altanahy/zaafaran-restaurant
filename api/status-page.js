'use strict';
// GET /status - the status page, rendered here so it answers as a page on the deployed host.
const status_page_1 = require("../status/status-page");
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
module.exports = async (req, res) => {
    try {
        const html = await (0, status_page_1.render)(CFG);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        // The portfolio asks this page from every card and the watch asks it on a timer. It is a report,
    // not a live session: five minutes at the edge means most visits run no code at all, and Fluid
    // CPU is only spent while code runs.
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.end(html);
    }
    catch (e) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('status page failed: ' + String(e?.message || e));
    }
};
