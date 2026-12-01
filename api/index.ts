import type { Request, Response } from 'express';
import app from '../server.js';

export default function handler(req: Request, res: Response) {
  const rawUrl = req.url || '/api/health';
  if (!rawUrl.startsWith('/api')) {
    req.url = `/api${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;
  }
  return app(req, res);
}
