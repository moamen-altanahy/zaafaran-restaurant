import type { ApiRequest, ApiResponse } from '../lib/hardening';
import handler = require('./index');
export = (req: ApiRequest, res: ApiResponse) => {
  const scope = (req.query && req.query.scope) || 'active';
  req.url = '/api/orders?scope=' + encodeURIComponent(scope);
  return handler(req, res);
};
