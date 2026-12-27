"use strict";
const handler = require("./index");
module.exports = (req, res) => { req.url = '/api/config'; return handler(req, res); };
