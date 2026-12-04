const h = require('./index.js');
module.exports = (req, res) => { req.url = '/api/stats'; return h(req, res); };
