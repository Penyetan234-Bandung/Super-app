import type { IncomingMessage, ServerResponse } from 'node:http';
import { processRfidAbsensiRequest } from '../../server/absensiHandler.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (payload: unknown) => void;
}

async function readRawRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.length;
      if (totalBytes > 16384) {
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  let rawBody: string | undefined;
  if (req.body === undefined && req.method === 'POST') {
    try {
      rawBody = await readRawRequestBody(req);
    } catch {
      res.statusCode = 413;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: 'Payload terlalu besar.' }));
      return;
    }
  }

  const result = await processRfidAbsensiRequest({
    method: req.method,
    body: req.body,
    rawBody,
    headers: req.headers,
  });

  if (typeof res.status === 'function') {
    const statusTarget = res.status(result.statusCode);
    if (typeof statusTarget?.json === 'function') {
      statusTarget.json(result.body);
      return;
    }
  }

  res.statusCode = result.statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(result.body));
}
