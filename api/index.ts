import type { Request, Response } from 'express';
import { createApiApp } from '../server.js';

const app = createApiApp();

/**
 * Vercel serverless entrypoint forwarding `/api/*` requests to Express.
 * Restores `/api/<path>` if Vercel rewrites `/api/(.*)` to `/api/index?__path=$1`.
 */
export default function handler(req: Request, res: Response) {
  if (req.url && req.url.startsWith('/api/index')) {
    const parsed = new URL(req.url, 'https://vercel.local');
    const pathSegment = parsed.searchParams.get('__path') || '';
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    req.url = `/api/${pathSegment}${qs ? `?${qs}` : ''}`;
  }
  return app(req, res);
}
