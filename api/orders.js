"use strict";
const handler = require("./index");
module.exports = (req, res) => {
    const scope = (req.query && req.query.scope) || 'active';
    req.url = '/api/orders?scope=' + encodeURIComponent(scope);
    return handler(req, res);
};
