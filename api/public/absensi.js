/**
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<string>}
 */
async function readRawRequestBody(req) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let totalBytes = 0;
    req.on('data', (chunk) => {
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

/**
 * @param {any} res
 * @param {number} statusCode
 * @param {Record<string, unknown>} body
 */
function sendJsonResponse(res, statusCode, body) {
  if (typeof res?.status === 'function') {
    const statusTarget = res.status(statusCode);
    if (typeof statusTarget?.json === 'function') {
      statusTarget.json(body);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/**
 * @param {any} req
 * @param {any} res
 */
export default async function handler(req, res) {
  try {
    let rawBody;
    if (req.body === undefined && req.method === 'POST') {
      try {
        rawBody = await readRawRequestBody(req);
      } catch {
        sendJsonResponse(res, 413, { ok: false, error: 'Payload terlalu besar.' });
        return;
      }
    }

    const { processRfidAbsensiRequest } = await import('../_lib/absensiHandler.mjs');
    const result = await processRfidAbsensiRequest({
      method: req.method,
      body: req.body,
      rawBody,
      headers: req.headers,
    });
    sendJsonResponse(res, result.statusCode, result.body);
  } catch (err) {
    sendJsonResponse(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}
