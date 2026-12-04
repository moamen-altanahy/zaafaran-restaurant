const h = require('./index.js');
module.exports = (req, res) => { req.url = '/api/config'; return h(req, res); };
