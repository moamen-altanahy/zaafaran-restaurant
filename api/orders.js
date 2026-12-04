const h = require('./index.js');
module.exports = (req, res) => {
  const scope = (req.query && req.query.scope) || 'active';
  req.url = '/api/orders?scope=' + encodeURIComponent(scope);
  return h(req, res);
};
