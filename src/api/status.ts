import type { ApiRequest, ApiResponse } from '../lib/hardening';
import handler = require('./index');
export = (req: ApiRequest, res: ApiResponse) => {
  const id = (req.query && req.query.id) || '';
  req.url = '/api/orders/' + encodeURIComponent(id) + '/status';
  return handler(req, res);
};
