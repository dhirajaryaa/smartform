import {
  extractProviderErrorDetail,
  isLocalEndpointUrl,
  normalizeOpenAICompatibleBaseUrl,
  parseRetryAfterMs,
  PROVIDERS,
} from '@/ai/providers';
import { ConnectionTestResult, SmartAIResponse } from '@/ai/types';
import { API_TIMEOUT_MS, isTimeoutError, withRequestTimeout } from '@/lib/http';

export interface CustomProviderOptions {
  baseUrl?: string;
  model: string;
  apiKey?: string;
}

async function sendCustomChatRequest(
  baseUrl: string,
  headers: Record<string, string>,
  model: string,
  prompt: string,
  useJsonFormat: boolean,
  signal: AbortSignal,
): Promise<{
  ok: boolean;
  status: number;
  retryAfterMs?: number;
  rawBody: string;
}> {
  const body: Record<string, unknown> = {
    model,
    messages: [
      {
        role: 'system',
        content: 'Output strictly a single JSON object matching the requested field IDs.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.2,
  };

  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });

  return {
    ok: res.ok,
    status: res.status,
    retryAfterMs: parseRetryAfterMs(res),
    rawBody: await res.text(),
  };
}

function buildNetworkErrorMessage(baseUrl: string): string {
  if (isLocalEndpointUrl(baseUrl)) {
    return `Could not connect to ${baseUrl}. Make sure your local server (Ollama / LM Studio) is running and allows extension origin requests (e.g. OLLAMA_ORIGINS=*).`;
  }
  return `Network or CORS error reaching ${baseUrl}. Check the URL and server availability.`;
}

export async function callCustomProvider(
  prompt: string,
  options: CustomProviderOptions,
): Promise<SmartAIResponse> {
  let normalizedBaseUrl: string;
  try {
    normalizedBaseUrl = normalizeOpenAICompatibleBaseUrl(options.baseUrl || '');
  } catch (err) {
    return {
      success: false,
      errorCode: 'INVALID_URL',
      message: err instanceof Error ? err.message : 'Invalid custom endpoint URL.',
    };
  }

  const model = options.model.trim();
  if (!model) {
    return {
      success: false,
      errorCode: 'MISSING_MODEL',
      message: 'Enter a model ID for your custom/local endpoint (for example llama3.2).',
    };
  }

  const headers = PROVIDERS.custom.headers(options.apiKey);
  const startedAt = Date.now();

  let response: {
    ok: boolean;
    status: number;
    retryAfterMs?: number;
    rawBody: string;
  };
  try {
    response = await withRequestTimeout(
      API_TIMEOUT_MS.aiChat,
      async (signal) => {
        const first = await sendCustomChatRequest(
          normalizedBaseUrl,
          headers,
          model,
          prompt,
          true,
          signal,
        );
        // Fallback gracefully if a local/custom OpenAI-compatible server rejects response_format.
        if (!first.ok && (first.status === 400 || first.status === 422)) {
          const lowerErr = first.rawBody.toLowerCase();
          if (
            lowerErr.includes('response_format') ||
            lowerErr.includes('json_object') ||
            lowerErr.includes('format') ||
            lowerErr.includes('unsupported')
          ) {
            return sendCustomChatRequest(
              normalizedBaseUrl,
              headers,
              model,
              prompt,
              false,
              signal,
            );
          }
        }
        return first;
      },
      'Custom endpoint',
    );
  } catch (err) {
    if (isTimeoutError(err)) {
      return {
        success: false,
        errorCode: 'TIMEOUT',
        message: `${err.message} Check your model or server response time.`,
      };
    }
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      message: buildNetworkErrorMessage(normalizedBaseUrl),
    };
  }

  const latencyMs = Date.now() - startedAt;

  if (!response.ok) {
    const detail = extractProviderErrorDetail(response.rawBody);

    if (response.status === 400 || response.status === 422) {
      return {
        success: false,
        errorCode: response.status,
        message: detail
          ? `Endpoint error (${response.status}): ${detail}`
          : `Endpoint rejected request (${response.status}).`,
      };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        success: false,
        errorCode: response.status,
        message: 'Custom endpoint rejected authentication (401/403). Check your optional API key.',
      };
    }
    if (response.status === 404) {
      return {
        success: false,
        errorCode: 404,
        message: detail
          ? `Endpoint or model not found (404): ${detail}`
          : `404 Not Found at ${normalizedBaseUrl}/chat/completions. Check base URL and model "${model}".`,
      };
    }
    if (response.status === 429) {
      return {
        success: false,
        errorCode: 429,
        retryAfterMs: response.retryAfterMs ?? 10000,
        message: detail || 'Custom endpoint rate limit reached (429).',
      };
    }

    return {
      success: false,
      errorCode: response.status,
      message: detail
        ? `Custom endpoint error (${response.status}): ${detail}`
        : `Custom endpoint error (${response.status}).`,
    };
  }

  const data = JSON.parse(response.rawBody) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';

  if (!text.trim()) {
    return {
      success: false,
      errorCode: 'EMPTY_RESPONSE',
      message: 'Custom endpoint returned an empty response.',
    };
  }

  return {
    success: true,
    data: text,
    latencyMs,
  };
}

export async function fetchCustomEndpointModels(
  baseUrl: string,
  apiKey?: string,
): Promise<{ models: string[]; latencyMs: number }> {
  const normalizedBaseUrl = normalizeOpenAICompatibleBaseUrl(baseUrl);
  const headers = PROVIDERS.custom.headers(apiKey);
  const startedAt = Date.now();

  let payload: {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string } | string>;
  };
  try {
    payload = await withRequestTimeout(
      API_TIMEOUT_MS.aiMetadata,
      async (signal) => {
        const res = await fetch(`${normalizedBaseUrl}/models`, {
          method: 'GET',
          headers,
          signal,
        });

        if (!res.ok) {
          const detail = extractProviderErrorDetail(await res.text().catch(() => ''));
          if (res.status === 401 || res.status === 403) {
            throw new Error('Authentication failed (401/403). Check your API key.');
          }
          throw new Error(
            detail
              ? `Failed to list models (${res.status}): ${detail}`
              : `Failed to list models (${res.status}) at ${normalizedBaseUrl}/models.`,
          );
        }

        return (await res.json()) as {
          data?: Array<{ id?: string }>;
          models?: Array<{ id?: string; name?: string } | string>;
        };
      },
      'Endpoint /models request',
    );
  } catch (err) {
    if (isTimeoutError(err)) {
      throw new Error(err.message);
    }
    if (
      err instanceof Error &&
      (err.message.startsWith('Authentication failed') ||
        err.message.startsWith('Failed to list models'))
    ) {
      throw err;
    }
    throw new Error(buildNetworkErrorMessage(normalizedBaseUrl));
  }

  const latencyMs = Date.now() - startedAt;

  let models: string[] = [];
  if (Array.isArray(payload.data)) {
    models = payload.data
      .map((item) => item?.id)
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } else if (Array.isArray(payload.models)) {
    models = payload.models
      .map((item) => (typeof item === 'string' ? item : item?.id || item?.name))
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  }

  return { models, latencyMs };
}

export async function testCustomConnection(
  options: CustomProviderOptions,
): Promise<ConnectionTestResult> {
  let normalizedBaseUrl: string;
  try {
    normalizedBaseUrl = normalizeOpenAICompatibleBaseUrl(options.baseUrl || '');
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Invalid custom base URL.',
    };
  }

  const startedAt = Date.now();
  try {
    const { models, latencyMs } = await fetchCustomEndpointModels(
      normalizedBaseUrl,
      options.apiKey,
    );

    if (options.model.trim() && models.length > 0 && !models.includes(options.model.trim())) {
      return {
        success: true,
        latencyMs,
        models,
        message: `Connected (${latencyMs}ms, ${models.length} models), though "${options.model.trim()}" was not in /models.`,
      };
    }

    return {
      success: true,
      latencyMs,
      models,
      message:
        models.length > 0
          ? `Connected in ${latencyMs}ms (${models.length} ${models.length === 1 ? 'model' : 'models'} found).`
          : `Connected in ${latencyMs}ms.`,
    };
  } catch (modelsErr) {
    // Some OpenAI-compatible gateways disable GET /models; if model is filled, test tiny chat completion.
    if (options.model.trim()) {
      const chatRes = await callCustomProvider('Reply with {"ok":"1"} only.', {
        baseUrl: normalizedBaseUrl,
        model: options.model.trim(),
        apiKey: options.apiKey,
      });
      if (chatRes.success) {
        return {
          success: true,
          latencyMs: chatRes.latencyMs ?? Date.now() - startedAt,
          message: `Connected via chat completions in ${chatRes.latencyMs ?? Date.now() - startedAt}ms.`,
        };
      }
      return {
        success: false,
        message: chatRes.message || 'Custom connection failed.',
      };
    }

    return {
      success: false,
      message:
        modelsErr instanceof Error ? modelsErr.message : 'Custom connection failed.',
    };
  }
}
