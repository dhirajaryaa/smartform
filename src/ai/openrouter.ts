import {
  extractProviderErrorDetail,
  OPENROUTER_FREE_MODELS,
  parseRetryAfterMs,
  PROVIDERS,
} from '@/ai/providers';
import { SmartAIResponse } from '@/ai/types';
import { API_TIMEOUT_MS, isTimeoutError, withRequestTimeout } from '@/lib/http';

async function sendOpenRouterRequest(
  prompt: string,
  apiKey: string,
  model: string,
  useJsonFormat: boolean,
  signal: AbortSignal,
): Promise<{
  ok: boolean;
  status: number;
  retryAfterMs?: number;
  rawBody: string;
}> {
  const provider = PROVIDERS.openrouter;
  const body: Record<string, unknown> = {
    model,
    messages: [
      {
        role: 'system',
        content:
          'You return strictly a single raw JSON object mapping field ids to string values, with no markdown or prose.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.2,
  };

  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(`${provider.baseURL}/chat/completions`, {
    method: 'POST',
    headers: provider.headers(apiKey),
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

export async function callOpenRouter(
  prompt: string,
  apiKey: string,
  modelOverride?: string,
): Promise<SmartAIResponse> {
  const provider = PROVIDERS.openrouter;
  const model = modelOverride?.trim() || provider.model;
  const startedAt = Date.now();

  const knownModel = OPENROUTER_FREE_MODELS.find((m) => m.id === model);
  const tryJsonModeFirst = knownModel?.supportsJsonMode !== false;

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
        const first = await sendOpenRouterRequest(
          prompt,
          apiKey,
          model,
          tryJsonModeFirst,
          signal,
        );
        // Some OpenRouter free models reject `response_format: { type: "json_object" }`.
        // Retry once without `response_format` and rely on prompt + safe JSON extraction.
        if (!first.ok && first.status === 400 && tryJsonModeFirst) {
          const lowerErr = first.rawBody.toLowerCase();
          if (
            lowerErr.includes('response_format') ||
            lowerErr.includes('structured') ||
            lowerErr.includes('json_object') ||
            lowerErr.includes('unsupported')
          ) {
            return sendOpenRouterRequest(prompt, apiKey, model, false, signal);
          }
        }
        return first;
      },
      'OpenRouter',
    );
  } catch (err) {
    if (isTimeoutError(err)) {
      return {
        success: false,
        errorCode: 'TIMEOUT',
        message: `${err.message} Try again or switch to another free model.`,
      };
    }
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      message: 'Network error reaching OpenRouter. Check your internet connection.',
    };
  }

  const latencyMs = Date.now() - startedAt;

  if (!response.ok) {
    const detail = extractProviderErrorDetail(response.rawBody);

    if (response.status === 400) {
      return {
        success: false,
        errorCode: 400,
        message: detail
          ? `OpenRouter rejected request: ${detail}`
          : 'OpenRouter rejected the request (400).',
      };
    }
    if (response.status === 401) {
      return {
        success: false,
        errorCode: 401,
        message: 'OpenRouter API key is invalid or unauthorized.',
      };
    }
    if (response.status === 402) {
      return {
        success: false,
        errorCode: 402,
        message:
          'OpenRouter requires credits for that selection. Switch to a :free model or openrouter/free.',
      };
    }
    if (response.status === 404) {
      return {
        success: false,
        errorCode: 404,
        message: `OpenRouter free model "${model}" is unavailable or rotated. Refresh free models or pick openrouter/free.`,
      };
    }
    if (response.status === 429) {
      return {
        success: false,
        errorCode: 429,
        retryAfterMs: response.retryAfterMs ?? 12000,
        message:
          detail ||
          'OpenRouter free-tier rate limit reached. Wait a moment or try openrouter/free.',
      };
    }

    return {
      success: false,
      errorCode: response.status,
      message: detail
        ? `OpenRouter error (${response.status}): ${detail}`
        : `OpenRouter error (${response.status}).`,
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
      message:
        'OpenRouter free model returned an empty response. Try again or switch to openrouter/free.',
    };
  }

  return {
    success: true,
    data: text,
    latencyMs,
  };
}
