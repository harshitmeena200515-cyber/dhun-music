import type { Request, Response } from 'express';
import { createApiApp } from '../server';

const app = createApiApp();

/**
 * Vercel serverless entrypoint forwarding `/api/*` requests to Express.
 */
export default function handler(req: Request, res: Response) {
  return app(req, res);
}
