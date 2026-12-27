"use strict";
const handler = require("./index");
module.exports = (req, res) => { req.url = '/api/menu'; return handler(req, res); };
