import type { IncomingMessage, ServerResponse } from 'node:http';

export const AI_PROXY_PATH: string;
export function handleAiProxy(req: IncomingMessage, res: ServerResponse): Promise<void>;
export function createAiProxyMiddleware(): (
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void,
) => void;
