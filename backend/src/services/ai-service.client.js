import { env } from '../config/env.js';
import { AppError } from '../utils/app-error.js';

const ANALYZE_TIMEOUT_MS = 5_000;
const ANSWER_TIMEOUT_MS = 12_000;
const HEALTH_TIMEOUT_MS = 5_000;

function getAiServiceBaseUrl() {
  if (!env.aiServiceUrl) {
    throw new AppError('AI service URL is not configured.', 503);
  }

  let url;
  try {
    url = new URL(env.aiServiceUrl);
  } catch {
    throw new AppError('AI service URL configuration is invalid.', 503);
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new AppError('AI service URL configuration is invalid.', 503);
  }

  return url;
}

function buildEndpointUrl(endpoint) {
  const url = getAiServiceBaseUrl();
  const basePath = url.pathname.replace(/\/+$/, '');
  url.pathname = `${basePath}/${endpoint}`;
  return url;
}

function getApiKey() {
  if (!env.aiServiceKey) {
    throw new AppError('AI service API key is not configured.', 503);
  }

  return env.aiServiceKey;
}

function serializePayload(payload) {
  try {
    const serialized = JSON.stringify(payload);

    if (serialized === undefined) {
      throw new Error('Payload is not JSON serializable.');
    }

    return serialized;
  } catch {
    throw new AppError('AI service request payload must be JSON serializable.', 400);
  }
}

function responseError(status) {
  if (status === 401) {
    return new AppError('AI service authentication failed.', 502);
  }

  if (status === 422) {
    return new AppError('AI service rejected the request payload.', 502);
  }

  if (status >= 500) {
    return new AppError('AI service is temporarily unavailable.', 503);
  }

  return new AppError('AI service request failed.', 502);
}

async function requestJson(endpoint, { method = 'GET', payload, requiresApiKey = false, timeoutMs = HEALTH_TIMEOUT_MS } = {}) {
  const url = buildEndpointUrl(endpoint);
  const headers = { Accept: 'application/json' };
  const signal = AbortSignal.timeout(timeoutMs);

  const options = {
    method,
    headers,
    signal,
  };

  if (requiresApiKey) {
    headers['X-API-Key'] = getApiKey();
  }

  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    options.body = serializePayload(payload);
  }

  let response;

  try {
    response = await fetch(url, options);
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') {
      throw new AppError('AI service request timed out.', 504);
    }

    throw new AppError('Could not connect to AI service.', 502);
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw responseError(response.status);
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') {
      throw new AppError('AI service request timed out.', 504);
    }

    throw new AppError('AI service returned invalid JSON.', 502);
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('AI service response must be a JSON object.', 502);
  }

  return data;
}

export function checkAiHealth() {
  return requestJson('health', {
    timeoutMs: HEALTH_TIMEOUT_MS,
  });
}

export function analyzeMessage(payload) {
  return requestJson('analyze', {
    method: 'POST',
    payload,
    requiresApiKey: true,
    timeoutMs: ANALYZE_TIMEOUT_MS,
  });
}

export function generateAnswer(payload) {
  return requestJson('answer', {
    method: 'POST',
    payload,
    requiresApiKey: true,
    timeoutMs: ANSWER_TIMEOUT_MS,
  });
}
