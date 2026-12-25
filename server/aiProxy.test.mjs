import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';
import { DEFAULT_CATALOG, cloneCatalog, createBlankDesign } from '../src/data/catalog';
import { detectProviderModels, generatePhotorealPreview } from '../src/lib/ai';
import { handleAiProxy } from './aiProxy.mjs';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBytes = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

/** Build a valid RGB PNG that the browser can display. */
function makeTestPng(width = 24, height = 24) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < width; x += 1) {
      const offset = rowStart + 1 + x * 3;
      raw[offset] = 20 + Math.round((x / width) * 60);
      raw[offset + 1] = 120 + Math.round((y / height) * 80);
      raw[offset + 2] = 140 + Math.round(((x + y) / (width + height)) * 70);
    }
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function readText(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server has no port.');
  return address.port;
}

async function close(server) {
  await new Promise((resolve) => server.close(() => resolve()));
}

const PNG = makeTestPng();
const PNG_B64 = PNG.toString('base64');
const JSON_HEADERS = { 'Content-Type': 'application/json' };

const providerRequests = [];
let providerPort = 0;
let proxyPort = 0;
let proxyUrl = '';
let providerBase = '';
let providerOrigin = '';

const providerServer = createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  const body = await readText(req);
  providerRequests.push({
    method: req.method || '',
    path,
    authorization: String(req.headers.authorization || ''),
    contentType: String(req.headers['content-type'] || ''),
    body,
  });

  if (req.method === 'GET' && path === '/v1/models') {
    json(
      res,
      200,
      JSON.stringify({
        data: [
          { id: 'acme/chat', architecture: { output_modalities: ['text'] } },
          { id: 'acme/painter', architecture: { output_modalities: ['image', 'text'] } },
          { id: 'gpt-image-1' },
          { id: 'google/gemini-2.5-flash-image' },
        ],
      }),
    );
    return;
  }

  if (req.method === 'POST' && path === '/v1/images/edits') {
    json(res, 404, JSON.stringify({ error: { message: 'Invalid URL (POST /v1/images/edits)' } }));
    return;
  }

  if (req.method === 'POST' && path === '/v1/images/generations') {
    let payload = {};
    try {
      payload = JSON.parse(body);
    } catch {
      // Keep the empty payload and let the model checks fall through.
    }
    if (payload.model === 'missing-model') {
      json(res, 404, '{"error":{"message":"The model \'missing-model\' does not exist."}}');
      return;
    }
    if (payload.model === 'no-image-provider') {
      json(res, 400, '{"error":{"message":"This provider does not offer image generation for this model."}}');
      return;
    }
    if (payload.model === 'auth-fail') {
      json(res, 401, '{"error":{"message":"Incorrect API key provided."}}');
      return;
    }
    json(res, 200, JSON.stringify({ data: [{ b64_json: PNG_B64 }] }));
    return;
  }

  if (req.method === 'POST' && path === '/v1/chat/completions') {
    json(
      res,
      200,
      JSON.stringify({
        choices: [
          {
            message: {
              images: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${PNG_B64}` } }],
            },
          },
        ],
      }),
    );
    return;
  }

  json(res, 404, '{"error":{"message":"Not found"}}');
});

const proxyServer = createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/api/ai/proxy') {
    void handleAiProxy(req, res);
    return;
  }
  res.writeHead(404, JSON_HEADERS);
  res.end('{"error":{"message":"Not found"}}');
});

beforeAll(async () => {
  providerPort = await listen(providerServer);
  proxyPort = await listen(proxyServer);
  providerOrigin = `http://127.0.0.1:${providerPort}`;
  providerBase = `${providerOrigin}/v1`;
  proxyUrl = `http://127.0.0.1:${proxyPort}/api/ai/proxy`;
});

afterAll(async () => {
  await Promise.all([close(providerServer), close(proxyServer)]);
});

function settings(patch = {}) {
  return {
    provider: 'openai',
    apiKey: 'test-key-123',
    baseUrl: providerBase,
    model: 'fake-image',
    size: '1024x1024',
    mode: 'generations',
    ...patch,
  };
}

function preview(patch = {}) {
  return {
    settings: settings(patch),
    design: createBlankDesign(),
    catalog: cloneCatalog(DEFAULT_CATALOG),
    snapshotDataUrl: 'data:image/png;base64,QUJD',
    proxyUrl,
  };
}

function lastRequest() {
  const request = providerRequests[providerRequests.length - 1];
  if (!request) throw new Error('The fake provider received no request.');
  return request;
}

describe('local AI proxy with a fake provider', () => {
  it('forwards model detection with the Authorization header and marks image-capable models', async () => {
    providerRequests.length = 0;
    const result = await detectProviderModels({
      baseUrl: providerBase,
      apiKey: 'super-secret-key',
      proxyUrl,
    });

    expect(result.endpoint).toBe(`${providerBase}/models`);
    expect(result.models).toEqual(
      expect.arrayContaining(['acme/chat', 'acme/painter', 'gpt-image-1', 'google/gemini-2.5-flash-image']),
    );
    expect(result.imageModels).toEqual(
      expect.arrayContaining(['acme/painter', 'gpt-image-1', 'google/gemini-2.5-flash-image']),
    );
    expect(result.imageModels).not.toContain('acme/chat');
    expect(providerRequests).toHaveLength(1);
    expect(lastRequest()).toMatchObject({
      method: 'GET',
      path: '/v1/models',
      authorization: 'Bearer super-secret-key',
    });
    expect(lastRequest().body).toBe('');
  });

  it('proxies JSON images/generations and returns a real PNG', async () => {
    providerRequests.length = 0;
    const result = await generatePhotorealPreview(
      preview({ provider: 'openai', model: 'fake-image', mode: 'generations' }),
    );

    expect(result.endpointUsed).toBe('generations');
    expect(result.isMock).toBe(false);
    expect(result.imageUrl.startsWith('data:image/png;base64,')).toBe(true);
    const decoded = Buffer.from(result.imageUrl.split(',')[1] ?? '', 'base64');
    expect(decoded.subarray(0, 8)).toEqual(PNG_SIGNATURE);
    expect(decoded.equals(PNG)).toBe(true);

    expect(providerRequests).toHaveLength(1);
    const request = lastRequest();
    expect(request).toMatchObject({
      method: 'POST',
      path: '/v1/images/generations',
      authorization: 'Bearer test-key-123',
    });
    expect(request.contentType).toContain('application/json');
    expect(request.authorization).not.toContain('proxyPort');
    const body = JSON.parse(request.body);
    expect(body.model).toBe('fake-image');
    expect(body.size).toBe('1024x1024');
    expect(String(body.prompt)).toContain('Scene brief:');
  });

  it('proxies chat-style image replies and returns a real PNG', async () => {
    providerRequests.length = 0;
    const result = await generatePhotorealPreview(
      preview({
        provider: 'openrouter',
        baseUrl: providerBase,
        model: 'google/gemini-2.5-flash-image',
        mode: 'edits',
      }),
    );

    expect(result.endpointUsed).toBe('chat-completions');
    expect(result.imageUrl.startsWith('data:image/png;base64,')).toBe(true);
    const decoded = Buffer.from(result.imageUrl.split(',')[1] ?? '', 'base64');
    expect(decoded.subarray(0, 8)).toEqual(PNG_SIGNATURE);
    expect(decoded.equals(PNG)).toBe(true);

    expect(providerRequests).toHaveLength(1);
    const request = lastRequest();
    expect(request).toMatchObject({
      method: 'POST',
      path: '/v1/chat/completions',
      authorization: 'Bearer test-key-123',
    });
    const body = JSON.parse(request.body);
    expect(body.model).toBe('google/gemini-2.5-flash-image');
    expect(Array.isArray(body.messages[0].content)).toBe(true);
  });

  it('falls back from an edit 404 to image generations through the proxy', async () => {
    providerRequests.length = 0;
    const result = await generatePhotorealPreview(
      preview({ provider: 'openai', model: 'fake-image', mode: 'auto' }),
    );

    expect(result.endpointUsed).toBe('generations');
    const decoded = Buffer.from(result.imageUrl.split(',')[1] ?? '', 'base64');
    expect(decoded.equals(PNG)).toBe(true);
    expect(providerRequests.map((request) => request.path)).toEqual([
      '/v1/images/edits',
      '/v1/images/edits',
      '/v1/images/generations',
    ]);
    expect(providerRequests[1].contentType).toContain('multipart/form-data; boundary=');
    expect(lastRequest()).toMatchObject({ path: '/v1/images/generations', authorization: 'Bearer test-key-123' });
  });

  it('returns the provider status and body unchanged for a provider error', async () => {
    providerRequests.length = 0;
    const expectedBody = '{"error":{"message":"The model \'missing-model\' does not exist."}}';
    const response = await fetch(proxyUrl, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({
        url: `${providerBase}/images/generations`,
        method: 'POST',
        headers: { Authorization: 'Bearer direct-key', 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'missing-model', prompt: 'x' }),
        bodyEncoding: 'utf8',
      }),
    });

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('x-tankcraft-proxy')).toBe('1');
    expect(await response.text()).toBe(expectedBody);
    expect(lastRequest()).toMatchObject({
      path: '/v1/images/generations',
      authorization: 'Bearer direct-key',
    });
  });

  it('reports the real 404, 401 and no-image-generation errors through the proxy', async () => {
    const missing = await generatePhotorealPreview(
      preview({ provider: 'openai', model: 'missing-model', mode: 'generations' }),
    ).catch((caught) => caught);
    expect(missing).toMatchObject({ kind: 'not-found', status: 404 });
    expect(missing.message).toContain('HTTP 404');
    expect(missing.message).toMatch(/model does not exist/i);
    expect(missing.message).toContain("The model 'missing-model' does not exist.");

    const rejected = await generatePhotorealPreview(
      preview({ provider: 'openai', model: 'auth-fail', mode: 'generations' }),
    ).catch((caught) => caught);
    expect(rejected).toMatchObject({ kind: 'auth', status: 401 });
    expect(rejected.message).toContain('HTTP 401');
    expect(rejected.message).toMatch(/rejected the API key/i);
    expect(rejected.message).toContain('Incorrect API key provided.');

    const noImage = await generatePhotorealPreview(
      preview({ provider: 'openai', model: 'no-image-provider', mode: 'generations' }),
    ).catch((caught) => caught);
    expect(noImage).toMatchObject({ kind: 'unsupported', status: 400 });
    expect(noImage.message).toContain('HTTP 400');
    expect(noImage.message).toMatch(/does not offer image generation/i);
    expect(noImage.message).toContain('This provider does not offer image generation for this model.');
    expect(noImage.message).not.toMatch(/CORS/i);
  });

  it('reports a network failure only when no response arrived', async () => {
    const direct = await fetch(proxyUrl, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({
        url: 'http://127.0.0.1:1/v1/models',
        method: 'GET',
        headers: { Authorization: 'Bearer some-key' },
      }),
    });
    expect(direct.status).toBe(502);
    expect(direct.headers.get('x-tankcraft-proxy-error')).toBe('network');
    const directBody = await direct.json();
    expect(directBody.error.message).toMatch(/could not reach/i);

    const error = await detectProviderModels({
      baseUrl: 'http://127.0.0.1:1/v1',
      apiKey: 'some-key',
      proxyUrl,
    }).catch((caught) => caught);
    expect(error).toMatchObject({ kind: 'network' });
    expect(error.message).toMatch(/failed before any response/i);
    expect(error.message).toMatch(/could not reach/i);
    expect(error.message).not.toMatch(/CORS/i);
    expect(error.message).not.toMatch(/HTTP 404/);
  });

  it('never logs the API key', async () => {
    const logs = [];
    const spies = ['log', 'info', 'warn', 'error'].map((method) =>
      vi.spyOn(console, method).mockImplementation((...args) => {
        logs.push(args.map((arg) => String(arg)).join(' '));
      }),
    );
    try {
      await detectProviderModels({ baseUrl: providerBase, apiKey: 'never-log-this-key', proxyUrl });
      await generatePhotorealPreview(
        preview({ provider: 'openai', baseUrl: providerBase, apiKey: 'never-log-this-key', mode: 'generations' }),
      );
      await fetch(proxyUrl, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          url: `${providerBase}/images/generations`,
          method: 'POST',
          headers: { Authorization: 'Bearer never-log-this-key', 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'missing-model' }),
          bodyEncoding: 'utf8',
        }),
      }).then((response) => response.text());
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
    expect(logs.some((line) => line.includes('never-log-this-key'))).toBe(false);
    expect(lastRequest().authorization).toBe('Bearer never-log-this-key');
  });
});
