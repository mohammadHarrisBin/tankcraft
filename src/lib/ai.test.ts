import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CATALOG, cloneCatalog, createBlankDesign } from '../data/catalog';
import {
  AI_PROVIDERS,
  AI_PROXY_PATH,
  AiPreviewError,
  DEFAULT_AI_SETTINGS,
  detectProviderModels,
  extractChatImageUrl,
  generatePhotorealPreview,
  looksLikeImageModel,
  normalizeBaseUrl,
  parseImageModelList,
  parseModelList,
  providerIdForBaseUrl,
  sortModelIds,
} from './ai';
import type { AiSettings } from '../types';

const SNAPSHOT = 'data:image/png;base64,QUJD';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Tankcraft-Proxy': '1', ...headers },
  });
}

function settings(patch: Partial<AiSettings> = {}): AiSettings {
  return {
    provider: 'openai',
    apiKey: 'test-key-123',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-image-1',
    size: '1024x1024',
    mode: 'auto',
    ...patch,
  };
}

function previewParams(overrides: Partial<AiSettings> = {}, proxyUrl?: string) {
  return {
    settings: settings(overrides),
    design: createBlankDesign(),
    catalog: cloneCatalog(DEFAULT_CATALOG),
    snapshotDataUrl: SNAPSHOT,
    proxyUrl,
  };
}

/** Parse the JSON envelope that the browser sends to /api/ai/proxy. */
function readEnvelope(init?: RequestInit) {
  return JSON.parse(String(init?.body ?? '{}')) as {
    url: string;
    method: string;
    headers: { Authorization: string; Accept?: string; 'Content-Type'?: string };
    body?: string;
    bodyEncoding?: string;
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('providers and model helpers', () => {
  it('keeps OpenAI, OpenRouter and Custom with clear defaults', () => {
    expect(AI_PROVIDERS.map((entry) => entry.id)).toEqual(['openai', 'openrouter', 'custom']);
    expect(AI_PROVIDERS.find((entry) => entry.id === 'openai')).toMatchObject({
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-image-1',
    });
    expect(AI_PROVIDERS.find((entry) => entry.id === 'openrouter')).toMatchObject({
      baseUrl: 'https://openrouter.ai/api/v1',
      defaultModel: 'google/gemini-2.5-flash-image',
    });
    expect(DEFAULT_AI_SETTINGS).toMatchObject({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-image-1',
    });
    expect(AI_PROXY_PATH).toBe('/api/ai/proxy');
  });

  it('normalizes base URLs without doubling endpoint paths', () => {
    expect(normalizeBaseUrl(' https://api.openai.com/v1/ ')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrl('https://api.openai.com/v1/images/generations')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrl('https://api.openai.com/v1/images/edits')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrl('https://openrouter.ai/api/v1/chat/completions')).toBe('https://openrouter.ai/api/v1');
    expect(normalizeBaseUrl('https://api.example.com/v1/models')).toBe('https://api.example.com/v1');
  });

  it('matches presets from the base URL and falls back to custom', () => {
    expect(providerIdForBaseUrl('https://api.openai.com/v1')).toBe('openai');
    expect(providerIdForBaseUrl('https://openrouter.ai/api/v1/')).toBe('openrouter');
    expect(providerIdForBaseUrl('https://api.together.xyz/v1')).toBe('custom');
    expect(providerIdForBaseUrl('https://api.groq.com/openai/v1')).toBe('custom');
    expect(providerIdForBaseUrl('https://images.example.com/v1')).toBe('custom');
  });

  it('recognizes common image model names', () => {
    for (const model of [
      'gpt-image-1',
      'dall-e-3',
      'black-forest-labs/FLUX.1-schnell',
      'stabilityai/stable-diffusion-xl',
      'google/imagen-4',
      'google/gemini-2.5-flash-image',
      'gemini-2.5-flash-image-preview',
      'bytedance/seedream-3',
      'ideogram/ideogram-v2',
    ]) {
      expect(looksLikeImageModel(model), model).toBe(true);
    }
    for (const model of ['gpt-4o', 'gpt-4o-mini', 'meta-llama/llama-3-70b', 'claude-3.5-sonnet', 'qwen-2.5-72b']) {
      expect(looksLikeImageModel(model), model).toBe(false);
    }
  });

  it('parses and sorts model lists from common shapes', () => {
    expect(parseModelList({ data: [{ id: 'gpt-4o' }, { id: 'gpt-image-1' }] })).toEqual([
      'gpt-image-1',
      'gpt-4o',
    ]);
    expect(parseModelList({ models: [{ name: 'text-model' }, { id: 'flux-dev' }] })).toEqual([
      'flux-dev',
      'text-model',
    ]);
    expect(parseModelList(['b-model', 'a-model', 'a-model'])).toEqual(['a-model', 'b-model']);
    expect(parseModelList({ data: [] })).toEqual([]);
    expect(sortModelIds(['zeta', 'imagen-4', 'alpha'])).toEqual(['imagen-4', 'alpha', 'zeta']);
  });

  it('marks image-capable models from provider metadata as well as names', () => {
    const payload = {
      data: [
        { id: 'acme/chat', architecture: { output_modalities: ['text'] } },
        { id: 'acme/painter', architecture: { output_modalities: ['image', 'text'] } },
        { id: 'acme/vision', architecture: { modality: 'text+image->text+image' } },
        { id: 'acme/chat-image-input', architecture: { modality: 'text+image->text' } },
        { id: 'gpt-image-1' },
        { id: 'acme/video', type: 'video' },
      ],
    };
    expect(parseImageModelList(payload)).toEqual(['gpt-image-1', 'acme/painter', 'acme/vision']);
    expect(parseImageModelList({ models: [{ name: 'sdxl-turbo' }, { name: 'text-only' }] })).toEqual(['sdxl-turbo']);
  });
});

describe('detectProviderModels through the local proxy', () => {
  it('sends GET /models through /api/ai/proxy with the key only in the envelope header', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(AI_PROXY_PATH);
      expect(init?.method).toBe('POST');
      const envelope = readEnvelope(init);
      expect(envelope.url).toBe('https://api.example.com/v1/models');
      expect(envelope.url).not.toContain('secret-key');
      expect(envelope.method).toBe('GET');
      expect(envelope.headers.Authorization).toBe('Bearer secret-key');
      return jsonResponse({
        data: [
          { id: 'acme/chat', architecture: { output_modalities: ['text'] } },
          { id: 'acme/painter', architecture: { output_modalities: ['image', 'text'] } },
          { id: 'flux-dev' },
        ],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await detectProviderModels({
      baseUrl: 'https://api.example.com/v1/chat/completions/',
      apiKey: 'secret-key',
    });

    expect(result.endpoint).toBe('https://api.example.com/v1/models');
    expect(result.models).toEqual(['flux-dev', 'acme/chat', 'acme/painter']);
    expect(result.imageModels).toEqual(['flux-dev', 'acme/painter']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports HTTP status, the rejected key and the provider message on 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ error: { message: 'Incorrect API key provided.' } }, 401),
      ),
    );
    const error = await detectProviderModels({ baseUrl: 'https://api.example.com/v1', apiKey: 'bad' }).catch(
      (caught) => caught,
    );
    expect(error).toBeInstanceOf(AiPreviewError);
    expect(error).toMatchObject({ kind: 'auth', status: 401 });
    expect(error.message).toContain('HTTP 401');
    expect(error.message).toMatch(/rejected the API key/i);
    expect(error.message).toContain('Incorrect API key provided.');
    expect(error.message).not.toMatch(/CORS/i);
  });

  it('reports a missing model list on 404 with the provider message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: { message: 'route not found for this base URL' } }, 404)),
    );
    const error = await detectProviderModels({ baseUrl: 'https://api.example.com/v1', apiKey: 'k' }).catch(
      (caught) => caught,
    );
    expect(error).toMatchObject({ kind: 'not-found', status: 404 });
    expect(error.message).toContain('HTTP 404');
    expect(error.message).toContain('route not found for this base URL');
    expect(error.message).not.toMatch(/CORS/i);
  });

  it('mentions network failure only when the request failed before any response', async () => {
    // The proxy answered with a synthetic 502 network marker.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          { error: { message: 'The local proxy could not reach https://api.example.com. (ENOTFOUND)' } },
          502,
          { 'X-Tankcraft-Proxy-Error': 'network' },
        ),
      ),
    );
    const proxyNetwork = await detectProviderModels({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'k',
    }).catch((caught) => caught);
    expect(proxyNetwork).toMatchObject({ kind: 'network' });
    expect(proxyNetwork.message).toMatch(/failed before any response/i);
    expect(proxyNetwork.message).toMatch(/could not reach|internet connection/i);
    expect(proxyNetwork.message).not.toMatch(/HTTP 401|HTTP 404/i);

    // The local proxy itself could not be reached.
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const localDown = await detectProviderModels({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'k',
    }).catch((caught) => caught);
    expect(localDown).toMatchObject({ kind: 'network' });
    expect(localDown.message).toMatch(/failed before any response/i);
    expect(localDown.message).toMatch(/local AI proxy/i);
    expect(localDown.message).not.toMatch(/CORS/i);
  });

  it('explains when the local proxy route is missing on a static host', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<!doctype html><title>Not found</title>', { status: 404, headers: { 'Content-Type': 'text/html' } })),
    );
    const error = await detectProviderModels({ baseUrl: 'https://api.example.com/v1', apiKey: 'k' }).catch(
      (caught) => caught,
    );
    expect(error).toMatchObject({ kind: 'network' });
    expect(error.message).toMatch(/local AI proxy did not answer/i);
    expect(error.message).toMatch(/TankCraft dev server or production server/i);
  });

  it('needs a valid URL and a key before it calls the network', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(detectProviderModels({ baseUrl: 'api.example.com', apiKey: 'k' })).rejects.toMatchObject({
      kind: 'config',
    });
    await expect(detectProviderModels({ baseUrl: 'https://api.example.com/v1', apiKey: '  ' })).rejects.toMatchObject({
      kind: 'config',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('chat-style image extraction', () => {
  it('reads images from OpenRouter message images, array content and markdown text', () => {
    expect(
      extractChatImageUrl({
        choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,AAAA' } }] } }],
      }),
    ).toBe('data:image/png;base64,AAAA');

    expect(
      extractChatImageUrl({
        choices: [{ message: { content: [{ type: 'image_url', image_url: 'https://cdn.example.com/a.png' }] } }],
      }),
    ).toBe('https://cdn.example.com/a.png');

    expect(
      extractChatImageUrl({
        choices: [{ message: { content: 'Here you go: ![preview](https://cdn.example.com/b.jpg)' } }],
      }),
    ).toBe('https://cdn.example.com/b.jpg');

    expect(extractChatImageUrl({ choices: [{ message: { content: 'Sorry, I cannot draw.' } }] })).toBeNull();
  });
});

describe('generatePhotorealPreview through the local proxy', () => {
  it('sends an OpenAI edit request through the proxy and reads b64_json', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ data: [{ b64_json: 'QUJD' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generatePhotorealPreview(previewParams({ provider: 'openai', mode: 'edits' }));

    expect(result).toEqual({
      imageUrl: 'data:image/png;base64,QUJD',
      endpointUsed: 'edits-json',
      isMock: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [proxyUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(proxyUrl).toBe(AI_PROXY_PATH);
    const envelope = readEnvelope(init);
    expect(envelope.url).toBe('https://api.openai.com/v1/images/edits');
    expect(envelope.url).not.toContain('test-key-123');
    expect(envelope.method).toBe('POST');
    expect(envelope.headers.Authorization).toBe('Bearer test-key-123');
    expect(envelope.headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(envelope.body));
    expect(body).toMatchObject({ model: 'gpt-image-1', n: 1, size: '1024x1024' });
    expect(body.images[0].image_url).toBe(SNAPSHOT);
    expect(body.prompt).toContain('Scene brief:');
  });

  it('falls back from an unsupported edit route to generations and still returns the image', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const rawUrl = String(input);
      if (rawUrl.startsWith('data:image/')) {
        return new Response(new Blob(['fake'], { type: 'image/png' }), { status: 200 });
      }
      expect(rawUrl).toBe(AI_PROXY_PATH);
      const envelope = readEnvelope(init);
      calls.push({ url: envelope.url, method: envelope.method });
      if (envelope.url.endsWith('/images/edits')) {
        return jsonResponse({ error: { message: 'This endpoint does not support edits.' } }, 404);
      }
      if (envelope.url.endsWith('/images/generations')) {
        return jsonResponse({ data: [{ url: 'https://cdn.example.com/tank.png' }] });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generatePhotorealPreview(previewParams({ provider: 'openai', mode: 'auto' }));

    expect(result.endpointUsed).toBe('generations');
    expect(result.imageUrl).toBe('https://cdn.example.com/tank.png');
    expect(calls.filter((call) => call.url.endsWith('/images/edits'))).toHaveLength(2);
    expect(calls.filter((call) => call.url.endsWith('/images/generations'))).toHaveLength(1);
    const generationCall = fetchMock.mock.calls.find(([input, init]) => {
      if (String(input).startsWith('data:')) return false;
      return readEnvelope(init).url.endsWith('/images/generations');
    })!;
    const body = JSON.parse(String(readEnvelope(generationCall[1] as RequestInit | undefined).body));
    expect(typeof body.prompt).toBe('string');
    expect(body.prompt).not.toContain('attached reference image');
  });

  it('uses OpenRouter chat completions through the proxy with the snapshot, then a text-only retry', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const rawUrl = String(input);
      if (rawUrl.startsWith('data:image/')) {
        return new Response(new Blob(['fake'], { type: 'image/png' }), { status: 200 });
      }
      expect(rawUrl).toBe(AI_PROXY_PATH);
      const envelope = readEnvelope(init);
      calls.push({ url: envelope.url, body: JSON.parse(String(envelope.body ?? '{}')) });
      if (calls.length === 1) return jsonResponse({ error: { message: 'image input not supported' } }, 404);
      return jsonResponse({
        choices: [{ message: { content: '![tank](https://cdn.example.com/openrouter.png)' } }],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generatePhotorealPreview(
      previewParams({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', mode: 'auto' }),
    );

    expect(result).toEqual({
      imageUrl: 'https://cdn.example.com/openrouter.png',
      endpointUsed: 'chat-completions',
      isMock: false,
    });
    expect(calls).toHaveLength(2);
    expect(calls.every((call) => call.url === 'https://openrouter.ai/api/v1/chat/completions')).toBe(true);
    const firstContent = (calls[0].body.messages as Array<{ content: unknown }>)[0].content;
    expect(Array.isArray(firstContent)).toBe(true);
    const secondContent = (calls[1].body.messages as Array<{ content: unknown }>)[0].content;
    expect(typeof secondContent).toBe('string');
    expect(calls[0].body.modalities).toEqual(['image', 'text']);
  });

  it('reports when a chat model replies without an image and includes the HTTP status', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: 'I can only write text.' } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const error = await generatePhotorealPreview(
      previewParams({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', mode: 'edits' }),
    ).catch((caught) => caught);
    expect(error).toMatchObject({ kind: 'empty' });
    expect(error.message).toMatch(/HTTP 200/);
    expect(error.message).toMatch(/replied without an image/i);
  });

  it('reports 401/403 with the provider message and does not retry other endpoints', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ error: { message: 'Incorrect API key provided.' } }, 401),
    );
    vi.stubGlobal('fetch', fetchMock);

    const error = await generatePhotorealPreview(previewParams()).catch((caught) => caught);
    expect(error).toBeInstanceOf(AiPreviewError);
    expect(error).toMatchObject({ kind: 'auth', status: 401 });
    expect(error.message).toContain('HTTP 401');
    expect(error.message).toMatch(/rejected the API key/i);
    expect(error.message).toContain('Incorrect API key provided.');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: { message: 'Forbidden: image generation is not supported' } }, 403)),
    );
    const forbidden = await generatePhotorealPreview(previewParams()).catch((caught) => caught);
    expect(forbidden).toMatchObject({ kind: 'auth', status: 403 });
    expect(forbidden.message).toContain('HTTP 403');
    expect(forbidden.message).toMatch(/rejected the API key/i);
    expect(forbidden.message).toContain('Forbidden: image generation is not supported');
  });

  it('reports that the model does not exist on 404 and keeps the provider message', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ error: { message: "The model 'missing-model' does not exist." } }, 404),
    );
    vi.stubGlobal('fetch', fetchMock);

    const error = await generatePhotorealPreview(
      previewParams({ provider: 'openai', model: 'missing-model', mode: 'generations' }),
    ).catch((caught) => caught);
    expect(error).toMatchObject({ kind: 'not-found', status: 404 });
    expect(error.message).toContain('HTTP 404');
    expect(error.message).toMatch(/model does not exist/i);
    expect(error.message).toContain("The model 'missing-model' does not exist.");
  });

  it('says the provider does not offer image generation when its message says so', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        { error: { message: 'This provider does not offer image generation for this model.' } },
        400,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const error = await generatePhotorealPreview(
      previewParams({ provider: 'openai', model: 'gpt-image-1', mode: 'generations' }),
    ).catch((caught) => caught);
    expect(error).toMatchObject({ kind: 'unsupported', status: 400 });
    expect(error.message).toContain('HTTP 400');
    expect(error.message).toMatch(/does not offer image generation/i);
    expect(error.message).toContain('This provider does not offer image generation for this model.');
    expect(error.message).not.toMatch(/CORS/i);
  });

  it('mentions network only when the proxy could not reach the provider', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          { error: { message: 'The local proxy could not reach https://api.example.com. (ENOTFOUND)' } },
          502,
          { 'X-Tankcraft-Proxy-Error': 'network' },
        ),
      ),
    );
    const error = await generatePhotorealPreview(previewParams()).catch((caught) => caught);
    expect(error).toMatchObject({ kind: 'network' });
    expect(error.message).toMatch(/failed before any response/i);
    expect(error.message).toMatch(/could not reach|internet connection/i);
    expect(error.message).not.toMatch(/HTTP 404|rejected the API key/i);
  });

  it('needs a key before it sends anything', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(generatePhotorealPreview(previewParams({ apiKey: '' }))).rejects.toMatchObject({ kind: 'config' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
