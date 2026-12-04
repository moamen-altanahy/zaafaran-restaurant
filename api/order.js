const h = require('./index.js');
module.exports = (req, res) => {
  const id = (req.query && req.query.id) || '';
  req.url = '/api/orders/' + encodeURIComponent(id);
  return h(req, res);
};
