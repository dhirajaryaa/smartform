import {
  extractProviderErrorDetail,
  OPENROUTER_FREE_MODELS,
  parseRetryAfterMs,
  PROVIDERS,
} from '@/ai/providers';
import { SmartAIResponse } from '@/ai/types';

async function sendOpenRouterRequest(
  prompt: string,
  apiKey: string,
  model: string,
  useJsonFormat: boolean,
): Promise<Response> {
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

  return fetch(`${provider.baseURL}/chat/completions`, {
    method: 'POST',
    headers: provider.headers(apiKey),
    body: JSON.stringify(body),
  });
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

  let res: Response;
  try {
    res = await sendOpenRouterRequest(prompt, apiKey, model, tryJsonModeFirst);
  } catch {
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      message: 'Network error reaching OpenRouter. Check your internet connection.',
    };
  }

  // Some OpenRouter free models reject `response_format: { type: "json_object" }`.
  // Retry once without `response_format` and rely on prompt + safe JSON extraction.
  if (!res.ok && res.status === 400 && tryJsonModeFirst) {
    const firstErrText = await res.text().catch(() => '');
    const lowerErr = firstErrText.toLowerCase();
    if (
      lowerErr.includes('response_format') ||
      lowerErr.includes('structured') ||
      lowerErr.includes('json_object') ||
      lowerErr.includes('unsupported')
    ) {
      try {
        res = await sendOpenRouterRequest(prompt, apiKey, model, false);
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          message: 'Network error reaching OpenRouter.',
        };
      }
    } else {
      const detail = extractProviderErrorDetail(firstErrText);
      return {
        success: false,
        errorCode: 400,
        message: detail
          ? `OpenRouter rejected request: ${detail}`
          : 'OpenRouter rejected the request (400).',
      };
    }
  }

  const latencyMs = Date.now() - startedAt;

  if (!res.ok) {
    const rawError = await res.text().catch(() => '');
    const detail = extractProviderErrorDetail(rawError);
    const retryAfterMs = parseRetryAfterMs(res);

    if (res.status === 401) {
      return {
        success: false,
        errorCode: 401,
        message: 'OpenRouter API key is invalid or unauthorized.',
      };
    }
    if (res.status === 402) {
      return {
        success: false,
        errorCode: 402,
        message:
          'OpenRouter requires credits for that selection. Switch to a :free model or openrouter/free.',
      };
    }
    if (res.status === 404) {
      return {
        success: false,
        errorCode: 404,
        message: `OpenRouter free model "${model}" is unavailable or rotated. Refresh free models or pick openrouter/free.`,
      };
    }
    if (res.status === 429) {
      return {
        success: false,
        errorCode: 429,
        retryAfterMs: retryAfterMs ?? 12000,
        message:
          detail ||
          'OpenRouter free-tier rate limit reached. Wait a moment or try openrouter/free.',
      };
    }

    return {
      success: false,
      errorCode: res.status,
      message: detail
        ? `OpenRouter error (${res.status}): ${detail}`
        : `OpenRouter error (${res.status}).`,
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
