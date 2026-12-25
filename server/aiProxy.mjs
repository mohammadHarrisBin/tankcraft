/**
 * Local AI proxy for TankCraft.
 *
 * The browser sends a small JSON envelope to /api/ai/proxy:
 *   { url, method, headers: { Authorization, Accept, "Content-Type"? }, body?, bodyEncoding? }
 *
 * The proxy forwards the request to the provider URL with the Authorization header and body, then
 * returns the provider status and body as they came back. The key is never stored or logged here.
 */
import { Buffer } from 'node:buffer';

export const AI_PROXY_PATH = '/api/ai/proxy';

const MAX_BODY_BYTES = 40 * 1024 * 1024;
const PROXY_MARKER = 'X-Tankcraft-Proxy';
const PROXY_ERROR = 'X-Tankcraft-Proxy-Error';

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    [PROXY_MARKER]: '1',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large for the local proxy.');
      error.code = 'TOO_LARGE';
      throw error;
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function readHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted && typeof value === 'string') return value;
  }
  return '';
}

function errorDetail(error) {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause;
  if (cause && typeof cause === 'object') {
    const code = typeof cause.code === 'string' ? cause.code : '';
    const message = typeof cause.message === 'string' ? cause.message : '';
    const text = [code, message].filter(Boolean).join(': ');
    if (text) return `${error.message} (${text})`;
  }
  return error.message;
}

/**
 * Handle POST /api/ai/proxy. Returns the provider status and body unchanged.
 * Never logs the request body, headers or API key.
 */
export async function handleAiProxy(req, res) {
  if (req.method !== 'POST') {
    sendJson(
      res,
      405,
      { error: { message: 'Use POST for /api/ai/proxy.' } },
      { [PROXY_ERROR]: 'request' },
    );
    return;
  }

  let payload;
  try {
    const raw = await readRequestBody(req);
    payload = JSON.parse(raw);
  } catch (error) {
    if (error && error.code === 'TOO_LARGE') {
      sendJson(
        res,
        413,
        { error: { message: 'The request is too large for the local proxy.' } },
        { [PROXY_ERROR]: 'request' },
      );
    } else {
      sendJson(
        res,
        400,
        { error: { message: 'The local proxy needs a JSON body.' } },
        { [PROXY_ERROR]: 'request' },
      );
    }
    return;
  }

  const targetUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    parsed = null;
  }
  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    sendJson(
      res,
      400,
      { error: { message: 'The proxy needs a valid http:// or https:// target URL.' } },
      { [PROXY_ERROR]: 'request' },
    );
    return;
  }

  const method = String(payload?.method || 'POST').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    sendJson(
      res,
      400,
      { error: { message: 'The local proxy supports GET and POST only.' } },
      { [PROXY_ERROR]: 'request' },
    );
    return;
  }

  const authorization = readHeader(payload?.headers, 'authorization').trim();
  if (!authorization) {
    sendJson(
      res,
      400,
      { error: { message: 'The proxy needs an Authorization header from the browser.' } },
      { [PROXY_ERROR]: 'request' },
    );
    return;
  }

  const headers = {
    Authorization: authorization,
    Accept: readHeader(payload?.headers, 'accept') || 'application/json',
  };
  const contentType = readHeader(payload?.headers, 'content-type');
  if (contentType) headers['Content-Type'] = contentType;

  let body;
  if (method !== 'GET' && payload?.body !== undefined && payload?.body !== null) {
    const rawBody = String(payload.body);
    body = payload.bodyEncoding === 'base64' ? Buffer.from(rawBody, 'base64') : rawBody;
  }

  let upstream;
  try {
    upstream = await fetch(parsed.toString(), { method, headers, body, redirect: 'follow' });
  } catch (error) {
    const detail = errorDetail(error);
    sendJson(
      res,
      502,
      { error: { message: `The local proxy could not reach ${parsed.origin}. (${detail})` } },
      { [PROXY_ERROR]: 'network' },
    );
    return;
  }

  let buffer;
  try {
    buffer = Buffer.from(await upstream.arrayBuffer());
  } catch {
    sendJson(
      res,
      502,
      { error: { message: `The provider at ${parsed.origin} closed the response before the body was read.` } },
      { [PROXY_ERROR]: 'network' },
    );
    return;
  }

  res.writeHead(upstream.status, {
    'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
    'Cache-Control': 'no-store',
    [PROXY_MARKER]: '1',
  });
  res.end(buffer);
}

/** Connect middleware for Vite dev and preview servers. All other paths pass through. */
export function createAiProxyMiddleware() {
  return (req, res, next) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== AI_PROXY_PATH) {
      next();
      return;
    }
    handleAiProxy(req, res).catch(() => {
      sendJson(
        res,
        500,
        { error: { message: 'The local proxy hit an unexpected error.' } },
        { [PROXY_ERROR]: 'request' },
      );
    });
  };
}
