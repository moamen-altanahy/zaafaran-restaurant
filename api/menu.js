const h = require('./index.js');
module.exports = (req, res) => { req.url = '/api/menu'; return h(req, res); };
