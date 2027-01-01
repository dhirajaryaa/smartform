import {
  extractProviderErrorDetail,
  isLocalEndpointUrl,
  normalizeOpenAICompatibleBaseUrl,
  parseRetryAfterMs,
  PROVIDERS,
} from '@/ai/providers';
import { ConnectionTestResult, SmartAIResponse } from '@/ai/types';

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
): Promise<Response> {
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

  return fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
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

  let res: Response;
  try {
    res = await sendCustomChatRequest(normalizedBaseUrl, headers, model, prompt, true);
  } catch {
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      message: buildNetworkErrorMessage(normalizedBaseUrl),
    };
  }

  // Fallback gracefully if a local/custom OpenAI-compatible server rejects response_format.
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    const firstErrText = await res.text().catch(() => '');
    const lowerErr = firstErrText.toLowerCase();
    if (
      lowerErr.includes('response_format') ||
      lowerErr.includes('json_object') ||
      lowerErr.includes('format') ||
      lowerErr.includes('unsupported')
    ) {
      try {
        res = await sendCustomChatRequest(normalizedBaseUrl, headers, model, prompt, false);
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          message: buildNetworkErrorMessage(normalizedBaseUrl),
        };
      }
    } else {
      const detail = extractProviderErrorDetail(firstErrText);
      return {
        success: false,
        errorCode: res.status,
        message: detail
          ? `Endpoint error (${res.status}): ${detail}`
          : `Endpoint rejected request (${res.status}).`,
      };
    }
  }

  const latencyMs = Date.now() - startedAt;

  if (!res.ok) {
    const rawError = await res.text().catch(() => '');
    const detail = extractProviderErrorDetail(rawError);
    const retryAfterMs = parseRetryAfterMs(res);

    if (res.status === 401 || res.status === 403) {
      return {
        success: false,
        errorCode: res.status,
        message: 'Custom endpoint rejected authentication (401/403). Check your optional API key.',
      };
    }
    if (res.status === 404) {
      return {
        success: false,
        errorCode: 404,
        message: detail
          ? `Endpoint or model not found (404): ${detail}`
          : `404 Not Found at ${normalizedBaseUrl}/chat/completions. Check base URL and model "${model}".`,
      };
    }
    if (res.status === 429) {
      return {
        success: false,
        errorCode: 429,
        retryAfterMs: retryAfterMs ?? 10000,
        message: detail || 'Custom endpoint rate limit reached (429).',
      };
    }

    return {
      success: false,
      errorCode: res.status,
      message: detail
        ? `Custom endpoint error (${res.status}): ${detail}`
        : `Custom endpoint error (${res.status}).`,
    };
  }

  const data = (await res.json()) as {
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

  let res: Response;
  try {
    res = await fetch(`${normalizedBaseUrl}/models`, {
      method: 'GET',
      headers,
    });
  } catch {
    throw new Error(buildNetworkErrorMessage(normalizedBaseUrl));
  }

  const latencyMs = Date.now() - startedAt;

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

  const payload = (await res.json()) as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string } | string>;
  };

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
