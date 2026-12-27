// One JSON object per line on stdout: any log collector can read a request without a parser.
// The request id is the one the response carries, so a log line and a user's error report join up.
import type { ApiRequest, ApiResponse } from './hardening';

export type LogLevel = 'info' | 'warn' | 'error';

export function log(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
  const line = { ts: new Date().toISOString(), level, msg, ...(fields || {}) };
  process.stdout.write(JSON.stringify(line) + '\n');
}

export function accessLog(req: Partial<ApiRequest>, res: ApiResponse, rid: string, startedAtNs: bigint): void {
  const ms = Number(process.hrtime.bigint() - startedAtNs) / 1e6;
  log('info', 'request', {
    requestId: rid,
    method: req.method || 'GET',
    path: String(req.url || '').split('?')[0],
    status: res.statusCode,
    ms: Math.round(ms * 10) / 10,
  });
}
