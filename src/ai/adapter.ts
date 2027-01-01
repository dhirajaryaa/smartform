import { callCustomProvider, testCustomConnection } from '@/ai/custom';
import { callOpenRouter } from '@/ai/openrouter';
import { extractProviderErrorDetail, PROVIDERS } from '@/ai/providers';
import {
  ConnectionTestResult,
  ResolvedAIConfig,
  SmartAIResponse,
} from '@/ai/types';
import { API_TIMEOUT_MS, isTimeoutError, withRequestTimeout } from '@/lib/http';

export async function callAI(
  prompt: string,
  config: ResolvedAIConfig,
): Promise<SmartAIResponse> {
  if (!config.provider) {
    return {
      success: false,
      errorCode: 'NO_PROVIDER',
      message: 'AI provider not selected.',
    };
  }

  const providerMeta = PROVIDERS[config.provider];
  if (!providerMeta) {
    return {
      success: false,
      errorCode: 'UNSUPPORTED_PROVIDER',
      message: `Provider "${config.provider}" is not supported.`,
    };
  }

  if (providerMeta.requiresApiKey && !config.apiKey.trim()) {
    return {
      success: false,
      errorCode: 'MISSING_API_KEY',
      message: `Add your ${providerMeta.label} API key in Settings first.`,
    };
  }

  switch (config.provider) {
    case 'openrouter':
      return callOpenRouter(prompt, config.apiKey.trim(), config.model);
    case 'custom':
      return callCustomProvider(prompt, {
        baseUrl: config.baseUrl,
        model: config.model,
        apiKey: config.apiKey,
      });
  }
}

export async function testProviderConnection(
  config: ResolvedAIConfig,
): Promise<ConnectionTestResult> {
  if (config.provider === 'custom') {
    return testCustomConnection({
      baseUrl: config.baseUrl,
      model: config.model,
      apiKey: config.apiKey,
    });
  }

  const providerMeta = PROVIDERS[config.provider];
  if (!config.apiKey.trim()) {
    return {
      success: false,
      message: `Enter your ${providerMeta.label} API key first.`,
    };
  }

  const startedAt = Date.now();
  try {
    const check = await withRequestTimeout(
      API_TIMEOUT_MS.aiMetadata,
      async (signal) => {
        const res = await fetch(`${providerMeta.baseURL}/key`, {
          method: 'GET',
          headers: providerMeta.headers(config.apiKey.trim()),
          signal,
        });
        if (!res.ok) {
          const detail = extractProviderErrorDetail(await res.text().catch(() => ''));
          return { ok: false as const, status: res.status, detail };
        }
        return { ok: true as const };
      },
      `${providerMeta.label} connection test`,
    );
    const latencyMs = Date.now() - startedAt;
    if (!check.ok) {
      return {
        success: false,
        message:
          check.status === 401
            ? 'OpenRouter API key is invalid (401).'
            : check.detail || `OpenRouter check failed (${check.status}).`,
      };
    }
    return {
      success: true,
      latencyMs,
      message: `OpenRouter key verified in ${latencyMs}ms.`,
    };
  } catch (err) {
    if (isTimeoutError(err)) {
      return {
        success: false,
        message: err.message,
      };
    }
    return {
      success: false,
      message: `Network error reaching ${providerMeta.label}.`,
    };
  }
}
