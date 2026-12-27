"use strict";
const handler = require("./index");
module.exports = (req, res) => { req.url = '/api/stats'; return handler(req, res); };
