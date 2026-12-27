import type { ApiRequest, ApiResponse } from '../lib/hardening';
import handler = require('./index');
export = (req: ApiRequest, res: ApiResponse) => { req.url = '/api/config'; return handler(req, res); };
