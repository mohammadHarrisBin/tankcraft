import { describeAquascape } from './pricing';
import type { AiProvider, AiSettings, Catalog, Design } from '../types';

export interface AiProviderPreset {
  id: AiProvider;
  name: string;
  baseUrl: string;
  defaultModel: string;
  hint: string;
}

/** Common OpenAI-compatible providers. A key is never stored here. */
export const AI_PROVIDERS: AiProviderPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-image-1',
    hint: 'Official OpenAI API. Use model gpt-image-1. It sends /images/edits and /images/generations.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash-image',
    hint: 'One key for many models. Image models reply through /chat/completions. Use google/gemini-2.5-flash-image.',
  },
  {
    id: 'custom',
    name: 'Custom',
    baseUrl: '',
    defaultModel: '',
    hint: 'Enter any OpenAI-compatible base URL that offers image models. It usually ends with /v1.',
  },
];

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'openai',
  apiKey: '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-image-1',
  size: '1024x1024',
  mode: 'auto',
};

export const AI_SIZE_OPTIONS = ['1024x1024', '1536x1024', '1024x1536'];

/** Same-origin route served by the Vite middleware and the production server. */
export const AI_PROXY_PATH = '/api/ai/proxy';

export type AiErrorKind =
  | 'config'
  | 'auth'
  | 'quota'
  | 'rate-limit'
  | 'not-found'
  | 'unsupported'
  | 'server'
  | 'network'
  | 'cancelled'
  | 'empty';

export class AiPreviewError extends Error {
  kind: AiErrorKind;
  status?: number;
  detail?: string;

  constructor(kind: AiErrorKind, message: string, status?: number, detail?: string) {
    super(message);
    this.name = 'AiPreviewError';
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

export type EndpointUsed = 'edits-json' | 'edits-multipart' | 'generations' | 'chat-completions';

export interface AiPreviewResult {
  imageUrl: string;
  endpointUsed: EndpointUsed;
  isMock: false;
}

/* ------------------------------------------------------------------ */
/* URL, providers and model helpers                                    */
/* ------------------------------------------------------------------ */

/** Trim slashes and common endpoint suffixes so paths are never doubled. */
export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(?:images\/(?:generations|edits)|chat\/completions|models)$/i, '');
}

export function providerIdForBaseUrl(baseUrl: string): AiProvider {
  const clean = normalizeBaseUrl(baseUrl).toLowerCase();
  const preset = AI_PROVIDERS.find((entry) => entry.id !== 'custom' && entry.baseUrl.toLowerCase() === clean);
  return preset ? preset.id : 'custom';
}

const IMAGE_MODEL_PATTERN =
  /gpt-[^/]*image|dall-?e|flux|stable[-_ ]?diffusion|sdxl|\bsd[-_ ]?3\b|imagen|gemini[^/]*image|image[-_ ]?preview|seedream|ideogram|recraft|qwen[-_ ]?image|kolors|cogview|wanx|midjourney|kandinsky|hidream|playground[-_ ]?v|lumina[-_ ]?image|photon|z-image|grok[-_ ]?image|jimeng|step[-_ ]?x/i;

/** A friendly guess. The list still lets the user pick any model the provider returns. */
export function looksLikeImageModel(modelId: string): boolean {
  return IMAGE_MODEL_PATTERN.test(modelId);
}

export function sortModelIds(models: string[]): string[] {
  const unique = Array.from(new Set(models.map((model) => model.trim()).filter(Boolean)));
  return unique.sort((a, b) => {
    const imageDelta = Number(looksLikeImageModel(b)) - Number(looksLikeImageModel(a));
    return imageDelta !== 0 ? imageDelta : a.localeCompare(b);
  });
}

function rawModelEntries(payload: unknown): unknown[] {
  const root = payload && typeof payload === 'object' && !Array.isArray(payload) ? (payload as Record<string, unknown>) : {};
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(root.data)) return root.data;
  if (Array.isArray(root.models)) return root.models;
  if (Array.isArray(root.result)) return root.result;
  return [];
}

function rawModelId(entry: unknown): string | null {
  if (typeof entry === 'string') return entry;
  if (!entry || typeof entry !== 'object') return null;
  const record = entry as Record<string, unknown>;
  const id = record.id ?? record.name ?? record.model ?? record.slug;
  return typeof id === 'string' ? id : null;
}

function listMentionsImage(value: unknown): boolean {
  return Array.isArray(value) && value.some((item) => typeof item === 'string' && /^image$/i.test(item.trim()));
}

function entryLooksImageCapable(record: Record<string, unknown>): boolean {
  const id = rawModelId(record) ?? '';
  if (looksLikeImageModel(id)) return true;

  // OpenAI-compatible / OpenRouter style capability metadata.
  for (const key of ['output_modalities', 'outputModalities', 'output_modality', 'outputModality']) {
    if (listMentionsImage(record[key])) return true;
    if (typeof record[key] === 'string' && /^image$/i.test(record[key].trim())) return true;
  }
  for (const key of ['architecture', 'capabilities', 'meta', 'metadata']) {
    const nested = record[key];
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) continue;
    const inner = nested as Record<string, unknown>;
    for (const innerKey of ['output_modalities', 'outputModalities', 'output_modality', 'outputModality']) {
      if (listMentionsImage(inner[innerKey])) return true;
      if (typeof inner[innerKey] === 'string' && /^image$/i.test(inner[innerKey].trim())) return true;
    }
    if (typeof inner.modality === 'string' && /->\s*[^>]*\bimage\b/i.test(inner.modality)) return true;
    if (
      inner.image_output === true ||
      inner.image_generation === true ||
      inner.image_generation === 'true' ||
      inner.text_to_image === true ||
      inner.image_output_supported === true
    ) {
      return true;
    }
  }

  if (record.supports_image_generation === true || record.image_generation === true) return true;
  for (const key of ['type', 'model_type', 'task', 'pipeline_tag', 'category']) {
    const value = record[key];
    if (typeof value === 'string' && /^(image)$|text[-_ ]?to[-_ ]?image|image[-_ ]?to[-_ ]?image|image[-_ ]?generation/i.test(value.trim())) {
      return true;
    }
  }
  return false;
}

/** Read model ids from common OpenAI-compatible list shapes. */
export function parseModelList(payload: unknown): string[] {
  const ids: string[] = [];
  for (const entry of rawModelEntries(payload)) {
    const id = rawModelId(entry);
    if (id) ids.push(id);
  }
  return sortModelIds(ids);
}

/** Mark models that can output images, using provider metadata first and the name pattern second. */
export function parseImageModelList(payload: unknown): string[] {
  const ids: string[] = [];
  for (const entry of rawModelEntries(payload)) {
    const id = rawModelId(entry);
    if (!id) continue;
    if (typeof entry === 'string') {
      if (looksLikeImageModel(id)) ids.push(id);
      continue;
    }
    if (entry && typeof entry === 'object' && entryLooksImageCapable(entry as Record<string, unknown>)) ids.push(id);
  }
  return sortModelIds(ids);
}

export interface DetectedModels {
  models: string[];
  /** Models that can output images, from provider metadata or the image-model name pattern. */
  imageModels: string[];
  endpoint: string;
}

/* ------------------------------------------------------------------ */
/* Prompts                                                             */
/* ------------------------------------------------------------------ */

/** Turn the current design into a precise brief for the image model. */
export function buildSceneBrief(design: Design, catalog: Catalog): string {
  return describeAquascape(design, catalog).join('\n');
}

export function buildAiPrompt(design: Design, catalog: Catalog, withReference: boolean): string {
  const brief = buildSceneBrief(design, catalog);
  const opening = withReference
    ? 'Use the attached reference image of a 3D aquarium design as the exact composition. Re-render this same aquarium as a real, photo-realistic photograph of a finished planted freshwater aquarium.'
    : 'Create a real, photo-realistic photograph of a finished planted freshwater aquarium that matches this exact design brief.';
  return [
    opening,
    '',
    'Keep the layout the same: the tank shape and proportions, the viewing angle, the placement, size and count of hardscape, plants and decorations, the substrate slope and colour, the background tone, and the swimming fish and clean-up crew. Do not add or remove aquascape elements.',
    '',
    'Replace every computer-generated look with real materials: low-iron glass with subtle reflections, crystal-clear water with gentle surface ripples and soft caustics, natural grain in the substrate, realistic bark, stone texture and leaf detail, and healthy vivid plants. Use soft top-down aquarium lighting, a dark calm studio backdrop, natural shadows and a shallow depth of field like a professional aquarium photograph shot on a 50 mm lens.',
    '',
    'No text, labels, logos, borders, user interface, people, hands or watermarks. The tank must be the clear hero of the image.',
    '',
    'Scene brief:',
    brief,
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

const NO_IMAGE_PATTERN =
  /\b(?:does(?:n't| not)|do(?:n't| not)|is(?:n't| not)|are(?:n't| not)|not)\s+(?:support(?:ed)?|offer(?:ed)?|available|provide[ds]?|capable of|able to)\b[^.]*\bimage|image(?:\s+generation|\s+models?|\s+output|\s+creation)?\s+(?:is|are)?\s*(?:not\s+(?:supported|available|offered)|unavailable|disabled|retired|deprecated|shut\s*down|sunset|discontinued|removed)|image[^.]{0,40}no\s+longer\s+(?:available|supported|offered|exists?|works?)|no\s+(?:image\s+)?(?:generation|image)\s+(?:is\s+)?(?:supported|available|offered)|only\s+(?:supports?|returns?|generates?)\s+text|can\s+only\s+(?:reply|respond|write|generate|return|produce)[^.]*\btext|only\s+(?:replies?|responds?|writes?|generates?|returns?|produces?)(?:\s+with)?\s+text|text[- ]only|no\s+endpoints?\s+found[^.]*\bimage|not\s+an?\s+image\s+model|image(?:\s+generation)?\s+has\s+been\s+(?:shut|retired|deprecated|disabled|discontinued)|no\s+longer\s+(?:offers?|supports?|provides?|has)\b[^.]*\bimage/i;

const MODEL_MISSING_PATTERN =
  /(?:model[^.]{0,80}(?:not\s+found|not\s+exist|does\s+not\s+exist|doesn't\s+exist|unknown|invalid|no\s+such|unavailable)|(?:unknown|invalid|no\s+such|missing)\s+model|model_not_found|the\s+model\b[^.]*\b(?:does\s+not|doesn't|is\s+not|isn't)\b)/i;

const ENDPOINT_MISSING_PATTERN =
  /invalid\s+url|no\s+route|cannot\s+post|unknown\s+endpoint|endpoint|route|method\s+not\s+allowed|\/images\/|\/chat\//i;

function readErrorKindForGeneric(status: number): AiErrorKind {
  if (status === 401 || status === 403) return 'auth';
  if (status === 402) return 'quota';
  if (status === 429) return 'rate-limit';
  if (status === 404) return 'not-found';
  if (status === 405 || status === 415 || status === 422 || status === 501) return 'unsupported';
  if (status >= 500) return 'server';
  return 'config';
}

function isFallbackWorthy(error: unknown): boolean {
  if (!(error instanceof AiPreviewError)) return false;
  if (error.kind === 'unsupported') return true;
  if (error.kind === 'config') {
    return [400, 404, 405, 415, 422, 501].includes(error.status ?? 0);
  }
  if (error.kind === 'not-found') {
    const detail = error.detail ?? '';
    if (!detail) return true;
    if (MODEL_MISSING_PATTERN.test(detail)) return false;
    return ENDPOINT_MISSING_PATTERN.test(detail) || !/\bmodel\b/i.test(detail);
  }
  return false;
}

function providerTextFromJson(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const record = payload as Record<string, unknown>;
  const candidates: unknown[] = [record.error, record.message, record.detail, record.error_description];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const nested = candidate as Record<string, unknown>;
      for (const key of ['message', 'detail', 'error_description', 'code', 'type']) {
        if (typeof nested[key] === 'string' && nested[key].trim()) return nested[key].trim();
      }
    }
  }
  return '';
}

async function readProviderError(response: Response): Promise<string> {
  let text = '';
  try {
    text = await response.text();
  } catch {
    return '';
  }
  if (!text) return '';
  try {
    const parsed = JSON.parse(text);
    const message = providerTextFromJson(parsed);
    if (message) return message.slice(0, 320).trim();
  } catch {
    // Not JSON. Some proxies return plain text or an HTML error page.
  }
  const stripped = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return stripped.slice(0, 320);
}

function providerSuffix(detail: string): string {
  return detail ? ` Provider message: “${detail}”` : '';
}

function describeHttpError(
  status: number,
  detail: string,
  options: { context: 'models' | 'image'; model?: string; endpoint?: string },
): { kind: AiErrorKind; message: string } {
  const suffix = providerSuffix(detail);

  if (status === 401 || status === 403) {
    const extra = options.context === 'models' ? '; it must also be allowed to list models' : '';
    return {
      kind: 'auth',
      message: `The provider rejected the API key (HTTP ${status}). Check that the key is correct and active${extra}.${suffix}`,
    };
  }
  if (status === 402) {
    return {
      kind: 'quota',
      message: `The provider says the account has no credit (HTTP ${status}). Add credit or pick another provider.${suffix}`,
    };
  }
  if (status === 429) {
    return {
      kind: 'rate-limit',
      message: `The provider is rate-limiting or out of quota (HTTP ${status}). Wait a moment and try again.${suffix}`,
    };
  }

  // A provider can return 400, 404 or 405 when it has no image generation service for this model.
  if (detail && NO_IMAGE_PATTERN.test(detail)) {
    return {
      kind: 'unsupported',
      message: `The provider does not offer image generation for this request (HTTP ${status}).${suffix} Pick a provider that offers image models, such as OpenAI or OpenRouter.`,
    };
  }

  if (status === 404) {
    if (options.context === 'models') {
      return {
        kind: 'not-found',
        message: `No model list was found at ${options.endpoint ?? 'this base URL'} (HTTP 404). Check the base URL.${suffix}`,
      };
    }
    const model = options.model ? ` “${options.model}”` : '';
    return {
      kind: 'not-found',
      message: `The model does not exist at this provider (HTTP 404). Check the model name${model} and the base URL.${suffix}`,
    };
  }
  if (status === 405 || status === 415 || status === 422 || status === 501) {
    return {
      kind: 'unsupported',
      message: `The provider does not offer this endpoint or request format (HTTP ${status}).${suffix}`,
    };
  }
  if (status >= 500) {
    return {
      kind: 'server',
      message: `The provider had a server error (HTTP ${status}). Try again in a moment.${suffix}`,
    };
  }
  return {
    kind: readErrorKindForGeneric(status),
    message: `The provider refused the request (HTTP ${status}).${suffix}`,
  };
}

function messageFromError(value: unknown): string {
  if (value instanceof Error) return value.message;
  return String(value);
}

function proxyUnreachableMessage(proxyUrl: string, error: unknown): string {
  return `The request failed before any response came back. Could not reach the local AI proxy at ${proxyUrl}. Check that the TankCraft server is running, then try again. (${messageFromError(error)})`;
}

async function readProxyErrorMessage(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (!text) return `HTTP ${response.status}`;
    try {
      const json = JSON.parse(text) as unknown;
      const message = providerTextFromJson(json);
      return message || text.slice(0, 240);
    } catch {
      return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240) || `HTTP ${response.status}`;
    }
  } catch {
    return `HTTP ${response.status}`;
  }
}

/* ------------------------------------------------------------------ */
/* Proxy transport                                                     */
/* ------------------------------------------------------------------ */

const PROXY_MARKER = 'x-tankcraft-proxy';
const PROXY_ERROR_HEADER = 'x-tankcraft-proxy-error';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

interface ProxyRequestParams {
  targetUrl: string;
  method: 'GET' | 'POST';
  apiKey: string;
  contentType?: string;
  body?: string;
  bodyEncoding?: 'utf8' | 'base64';
  signal?: AbortSignal;
  proxyUrl?: string;
}

/**
 * Send one request through the local /api/ai/proxy route.
 *
 * The browser never calls the provider directly. The key goes to the local proxy in the envelope
 * only for this request; the proxy never stores or logs it. Responses keep the provider status
 * and body, so callers can report the real HTTP error.
 */
async function proxyFetch(params: ProxyRequestParams): Promise<Response> {
  const proxyUrl = params.proxyUrl || AI_PROXY_PATH;
  const envelope: Record<string, unknown> = {
    url: params.targetUrl,
    method: params.method,
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      Accept: 'application/json',
    },
  };
  if (params.contentType) {
    (envelope.headers as Record<string, string>)['Content-Type'] = params.contentType;
  }
  if (params.body !== undefined) {
    envelope.body = params.body;
    envelope.bodyEncoding = params.bodyEncoding ?? 'utf8';
  }

  let response: Response;
  try {
    response = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(envelope),
      signal: params.signal,
    });
  } catch (error) {
    if (params.signal?.aborted) throw new AiPreviewError('cancelled', 'The request was cancelled.');
    throw new AiPreviewError('network', proxyUnreachableMessage(proxyUrl, error));
  }

  // If another static host answers instead of our proxy, say so plainly.
  if (response.headers.get(PROXY_MARKER) !== '1') {
    const contentType = response.headers.get('content-type') ?? '';
    const missing = !response.ok || contentType.includes('text/html') || contentType.includes('text/plain');
    await response.text().catch(() => '');
    if (missing) {
      throw new AiPreviewError(
        'network',
        `The request failed before any response came back from the provider. The local AI proxy did not answer at ${proxyUrl} (HTTP ${response.status}). Start the app with the TankCraft dev server or production server, then try again.`,
      );
    }
  }

  const proxyError = response.headers.get(PROXY_ERROR_HEADER);
  if (proxyError === 'network') {
    const detail = await readProxyErrorMessage(response);
    throw new AiPreviewError(
      'network',
      `The request failed before any response came back from the provider. ${detail} Check the base URL for ${params.targetUrl} and your internet connection.`,
    );
  }
  if (proxyError === 'request' || proxyError === 'internal') {
    const detail = await readProxyErrorMessage(response);
    throw new AiPreviewError(
      'config',
      `The local AI proxy refused the request (HTTP ${response.status}). ${detail}`,
    );
  }
  return response;
}

/* ------------------------------------------------------------------ */
/* Models list                                                         */
/* ------------------------------------------------------------------ */

/** GET {baseUrl}/models through the local proxy. The key is sent only for this request. */
export async function detectProviderModels(params: {
  baseUrl: string;
  apiKey: string;
  signal?: AbortSignal;
  proxyUrl?: string;
}): Promise<DetectedModels> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const apiKey = params.apiKey.trim();
  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new AiPreviewError('config', 'The base URL must start with http:// or https://.');
  }
  if (!apiKey) throw new AiPreviewError('config', 'Add your API key first.');

  const endpoint = `${baseUrl}/models`;
  const response = await proxyFetch({
    targetUrl: endpoint,
    method: 'GET',
    apiKey,
    signal: params.signal,
    proxyUrl: params.proxyUrl,
  });

  if (!response.ok) {
    const detail = await readProviderError(response);
    const problem = describeHttpError(response.status, detail, { context: 'models', endpoint });
    throw new AiPreviewError(problem.kind, problem.message, response.status, detail);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AiPreviewError(
      'empty',
      `The provider returned HTTP ${response.status}, but the model list was not valid JSON. Check the base URL.`,
    );
  }
  const models = parseModelList(payload);
  const imageModels = parseImageModelList(payload);
  return { models, imageModels, endpoint };
}

/* ------------------------------------------------------------------ */
/* Image generation                                                    */
/* ------------------------------------------------------------------ */

interface RawImageResponse {
  data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
  b64_json?: string;
  url?: string;
}

interface RawChatPart {
  type?: string;
  text?: string;
  url?: string;
  b64_json?: string;
  image_url?: { url?: string } | string;
}

interface RawChatChoice {
  message?: {
    content?: string | RawChatPart[];
    images?: RawChatPart[];
  };
  images?: RawChatPart[];
}

interface RawProviderResponse extends RawImageResponse {
  choices?: RawChatChoice[];
}

function extractStandardImage(payload: RawImageResponse): { imageUrl: string; revisedPrompt?: string } {
  const first = Array.isArray(payload.data) ? payload.data[0] : undefined;
  if (first?.b64_json) {
    return { imageUrl: `data:image/png;base64,${first.b64_json}`, revisedPrompt: first.revised_prompt };
  }
  if (first?.url) return { imageUrl: first.url, revisedPrompt: first.revised_prompt };
  if (payload.b64_json) return { imageUrl: `data:image/png;base64,${payload.b64_json}` };
  if (payload.url) return { imageUrl: payload.url };
  throw new AiPreviewError('empty', 'The provider returned no image data. Try again or check the selected model.');
}

function toImageSrc(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.startsWith('data:image/')) return text;
  if (/^https?:\/\//i.test(text)) return text;
  return null;
}

function urlFromPart(part: unknown): string | null {
  if (!part || typeof part !== 'object') return null;
  const record = part as RawChatPart;
  const imageUrl = record.image_url;
  const nested = typeof imageUrl === 'string' ? imageUrl : imageUrl && typeof imageUrl === 'object' ? imageUrl.url : undefined;
  const direct = toImageSrc(nested);
  if (direct) return direct;
  const url = toImageSrc(record.url);
  if (url) return url;
  if (typeof record.b64_json === 'string' && record.b64_json) {
    return `data:image/png;base64,${record.b64_json}`;
  }
  return null;
}

function imageFromText(text: string): string | null {
  const data = text.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/);
  if (data) return data[0];
  const markdown = text.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
  if (markdown) return markdown[1];
  const url = text.match(/https?:\/\/\S+\.(?:png|jpe?g|webp)(?:\?\S*)?/i);
  return url ? url[0] : null;
}

/** Read image output from OpenRouter and other chat-style responses. */
export function extractChatImageUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as RawProviderResponse;
  const choice = Array.isArray(record.choices) ? record.choices[0] : undefined;
  if (choice) {
    const imageLists = [choice.message?.images, choice.images];
    for (const list of imageLists) {
      if (!Array.isArray(list)) continue;
      for (const part of list) {
        const src = urlFromPart(part);
        if (src) return src;
      }
    }
    const content = choice.message?.content;
    if (typeof content === 'string') {
      const src = imageFromText(content);
      if (src) return src;
    } else if (Array.isArray(content)) {
      for (const part of content) {
        const src = urlFromPart(part);
        if (src) return src;
        if (typeof part.text === 'string') {
          const fromText = imageFromText(part.text);
          if (fromText) return fromText;
        }
      }
    }
  }
  // Some gateways wrap a normal images response inside a chat-style reply.
  try {
    return extractStandardImage(record).imageUrl;
  } catch {
    return null;
  }
}

interface ProviderRequestOptions {
  apiKey: string;
  model: string;
  signal?: AbortSignal;
  proxyUrl?: string;
}

async function postJson(
  url: string,
  body: unknown,
  options: ProviderRequestOptions,
): Promise<RawProviderResponse> {
  const response = await proxyFetch({
    targetUrl: url,
    method: 'POST',
    apiKey: options.apiKey,
    contentType: 'application/json',
    body: JSON.stringify(body),
    bodyEncoding: 'utf8',
    signal: options.signal,
    proxyUrl: options.proxyUrl,
  });
  if (!response.ok) {
    const detail = await readProviderError(response);
    const problem = describeHttpError(response.status, detail, {
      context: 'image',
      model: options.model,
      endpoint: url,
    });
    throw new AiPreviewError(problem.kind, problem.message, response.status, detail);
  }
  try {
    return (await response.json()) as RawProviderResponse;
  } catch {
    throw new AiPreviewError(
      'empty',
      `The provider returned HTTP ${response.status}, but the response was not valid JSON.`,
    );
  }
}

async function postMultipart(
  url: string,
  snapshotDataUrl: string,
  fields: Record<string, string>,
  options: ProviderRequestOptions,
): Promise<RawProviderResponse> {
  const blob = await (await fetch(snapshotDataUrl)).blob();
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('image', blob, 'aquarium-scene.png');
  const encoded = new Response(form);
  const contentType = encoded.headers.get('content-type') || 'multipart/form-data';
  const bytes = new Uint8Array(await encoded.arrayBuffer());
  const response = await proxyFetch({
    targetUrl: url,
    method: 'POST',
    apiKey: options.apiKey,
    contentType,
    body: bytesToBase64(bytes),
    bodyEncoding: 'base64',
    signal: options.signal,
    proxyUrl: options.proxyUrl,
  });
  if (!response.ok) {
    const detail = await readProviderError(response);
    const problem = describeHttpError(response.status, detail, {
      context: 'image',
      model: options.model,
      endpoint: url,
    });
    throw new AiPreviewError(problem.kind, problem.message, response.status, detail);
  }
  try {
    return (await response.json()) as RawProviderResponse;
  } catch {
    throw new AiPreviewError(
      'empty',
      `The provider returned HTTP ${response.status}, but the response was not valid JSON.`,
    );
  }
}

function buildChatBody(model: string, prompt: string, snapshotDataUrl: string | null): unknown {
  const content = snapshotDataUrl
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: snapshotDataUrl } },
      ]
    : prompt;
  return {
    model,
    messages: [{ role: 'user', content }],
    modalities: ['image', 'text'],
    n: 1,
  };
}

/**
 * Ask an image provider for a photo-real preview through the local proxy.
 *
 * OpenAI-compatible providers: edits (JSON, then multipart), image generations, and a chat-style
 * fallback for custom endpoints. OpenRouter: chat completions with the snapshot, then a text-only
 * chat request, then image generations as a last fallback.
 */
export async function generatePhotorealPreview(params: {
  settings: AiSettings;
  design: Design;
  catalog: Catalog;
  snapshotDataUrl: string;
  signal?: AbortSignal;
  proxyUrl?: string;
}): Promise<AiPreviewResult> {
  const { settings, design, catalog, snapshotDataUrl, signal, proxyUrl } = params;
  const apiKey = settings.apiKey.trim();
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const model = settings.model.trim();
  const provider = settings.provider ?? 'openai';
  if (!apiKey) {
    throw new AiPreviewError(
      'config',
      'No image model API key is set. Open AI settings and add your key.',
    );
  }
  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new AiPreviewError('config', 'The base URL must start with http:// or https://.');
  }
  if (!model) throw new AiPreviewError('config', 'Add an image model name in AI settings.');
  if (!snapshotDataUrl.startsWith('data:image/')) {
    throw new AiPreviewError('empty', 'The 3D scene snapshot is empty. Move the camera and try again.');
  }

  const editPrompt = buildAiPrompt(design, catalog, true);
  const generatePrompt = buildAiPrompt(design, catalog, false);
  const size = settings.size || '1024x1024';
  const mode = settings.mode;
  const requestOptions: ProviderRequestOptions = { apiKey, model, signal, proxyUrl };

  type Attempt = { endpoint: EndpointUsed; run: () => Promise<RawProviderResponse> };
  const attempts: Attempt[] = [];

  const pushEdits = () => {
    attempts.push({
      endpoint: 'edits-json',
      run: () =>
        postJson(
          `${baseUrl}/images/edits`,
          { model, prompt: editPrompt, n: 1, size, images: [{ image_url: snapshotDataUrl }] },
          requestOptions,
        ),
    });
    attempts.push({
      endpoint: 'edits-multipart',
      run: () =>
        postMultipart(
          `${baseUrl}/images/edits`,
          snapshotDataUrl,
          { model, prompt: editPrompt, n: '1', size },
          requestOptions,
        ),
    });
  };
  const pushGenerations = () => {
    attempts.push({
      endpoint: 'generations',
      run: () =>
        postJson(`${baseUrl}/images/generations`, { model, prompt: generatePrompt, n: 1, size }, requestOptions),
    });
  };
  const pushChat = (withSnapshot: boolean) => {
    attempts.push({
      endpoint: 'chat-completions',
      run: async () => {
        const payload = await postJson(
          `${baseUrl}/chat/completions`,
          buildChatBody(model, withSnapshot ? editPrompt : generatePrompt, withSnapshot ? snapshotDataUrl : null),
          requestOptions,
        );
        const imageUrl = extractChatImageUrl(payload);
        if (!imageUrl) {
          throw new AiPreviewError(
            'empty',
            'The provider returned HTTP 200, but the chat model replied without an image. Pick an image model in AI settings, or try another mode.',
          );
        }
        return { data: [{ url: imageUrl }] };
      },
    });
  };

  if (provider === 'openrouter') {
    if (mode !== 'generations') pushChat(true);
    if (mode === 'auto') pushChat(false);
    if (mode !== 'edits') pushGenerations();
  } else {
    if (mode !== 'generations') pushEdits();
    if (mode !== 'edits') {
      pushGenerations();
      if (provider === 'custom') pushChat(mode === 'auto');
    }
  }

  if (attempts.length === 0) throw new AiPreviewError('config', 'No image endpoint could be used.');

  let lastError: unknown = new AiPreviewError('config', 'No image endpoint could be used.');
  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = attempts[index];
    try {
      const payload = await attempt.run();
      const { imageUrl } = extractStandardImage(payload);
      return { imageUrl, endpointUsed: attempt.endpoint, isMock: false };
    } catch (error) {
      if (error instanceof AiPreviewError && error.kind === 'cancelled') throw error;
      lastError = error;
      const isLast = index === attempts.length - 1;
      if (isLast || !isFallbackWorthy(error)) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new AiPreviewError('config', messageFromError(lastError));
}

export function aiErrorMessage(error: unknown): string {
  if (error instanceof AiPreviewError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong while making the preview.';
}
