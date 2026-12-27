"use strict";
const handler = require("./index");
module.exports = (req, res) => {
    const id = (req.query && req.query.id) || '';
    req.url = '/api/orders/' + encodeURIComponent(id) + '/status';
    return handler(req, res);
};
