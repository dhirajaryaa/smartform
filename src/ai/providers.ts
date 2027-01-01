import { OpenRouterModelOption, ProviderName } from '@/ai/types';
import { API_TIMEOUT_MS, withRequestTimeout } from '@/lib/http';

export interface ProviderConfig {
  id: ProviderName;
  label: string;
  baseURL: string;
  model: string;
  requiresApiKey: boolean;
  headers: (apiKey?: string) => Record<string, string>;
}

export const DEFAULT_MODELS: Record<ProviderName, string> = {
  openrouter: 'openrouter/free',
  custom: '',
};

export const OPENROUTER_FREE_MODELS: ReadonlyArray<OpenRouterModelOption> = [
  {
    id: 'openrouter/free',
    name: 'OpenRouter: Auto Free Router',
    contextLength: 200000,
    supportsJsonMode: true,
    note: 'Recommended: automatically routes to an available free model',
  },
  {
    id: 'google/gemma-4-31b-it:free',
    name: 'Google: Gemma 4 31B (free)',
    contextLength: 262144,
    supportsJsonMode: true,
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    name: 'Google: Gemma 4 26B A4B (free)',
    contextLength: 262144,
    supportsJsonMode: true,
  },
  {
    id: 'z-ai/glm-5.3:free',
    name: 'Z.ai: GLM 5.3 (free)',
    contextLength: 1048576,
    supportsJsonMode: true,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    name: 'NVIDIA: Nemotron 3.5 Super VL (free)',
    contextLength: 1000000,
    supportsJsonMode: true,
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA: Nemotron 3 Ultra (free)',
    contextLength: 1000000,
    supportsJsonMode: false,
  },
  {
    id: 'prime-intellect/intellect-4:free',
    name: 'Prime Intellect: INTELLECT-4 (free)',
    contextLength: 1048576,
    supportsJsonMode: true,
  },
  {
    id: 'liquid/lfm-3-1.7b:free',
    name: 'LiquidAI: LFM3-1.7B (free)',
    contextLength: 262144,
    supportsJsonMode: true,
  },
];

export const PROVIDERS: Record<ProviderName, ProviderConfig> = {
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter Free',
    baseURL: 'https://openrouter.ai/api/v1',
    model: DEFAULT_MODELS.openrouter,
    requiresApiKey: true,
    headers: (key) => ({
      Authorization: `Bearer ${key || ''}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://github.com/dhirajaryaa/smartform',
      'X-Title': 'SmartForm',
    }),
  },
  custom: {
    id: 'custom',
    label: 'Custom / Local',
    baseURL: 'http://localhost:11434/v1',
    model: DEFAULT_MODELS.custom,
    requiresApiKey: false,
    headers: (key) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (key && key.trim().length > 0) {
        headers.Authorization = `Bearer ${key.trim()}`;
      }
      return headers;
    },
  },
};

export function normalizeOpenAICompatibleBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Enter a base URL (for example http://localhost:11434/v1).');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid URL starting with http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Endpoint URL must use http:// or https://.');
  }

  let path = parsed.pathname.replace(/\/+$/, '');
  path = path.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');

  return `${parsed.origin}${path}`;
}

export function isLocalEndpointUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const { hostname } = new URL(rawUrl);
    const host = hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local')
    );
  } catch {
    return false;
  }
}

export function parseRetryAfterMs(res: Response): number | undefined {
  const raw = res.headers.get('retry-after');
  if (!raw) return undefined;

  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.max(1000, Math.ceil(seconds * 1000));
  }

  const parsedDate = Date.parse(raw);
  if (!Number.isNaN(parsedDate)) {
    const delta = parsedDate - Date.now();
    if (delta > 0) return delta;
  }

  return undefined;
}

export function extractProviderErrorDetail(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim();
    }
    if (
      parsed.error &&
      typeof parsed.error === 'object' &&
      typeof parsed.error.message === 'string' &&
      parsed.error.message.trim()
    ) {
      return parsed.error.message.trim();
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim();
    }
  } catch {
    // Return clipped plain text if response wasn't JSON
  }
  return trimmed.slice(0, 180);
}

export async function fetchOpenRouterFreeModels(): Promise<OpenRouterModelOption[]> {
  const payload = await withRequestTimeout(
    API_TIMEOUT_MS.aiMetadata,
    async (signal) => {
      const res = await fetch(`${PROVIDERS.openrouter.baseURL}/models`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });

      if (!res.ok) {
        throw new Error(`OpenRouter models lookup failed (${res.status}).`);
      }

      return (await res.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          context_length?: number;
          pricing?: { prompt?: string; completion?: string };
          supported_parameters?: string[];
        }>;
      };
    },
    'OpenRouter models request',
  );

  const rows = Array.isArray(payload.data) ? payload.data : [];
  const freeModels: OpenRouterModelOption[] = rows
    .filter((entry) => {
      if (!entry.id) return false;
      const isRouter = entry.id === 'openrouter/free';
      const hasFreeSuffix = entry.id.endsWith(':free');
      const zeroPriced =
        entry.pricing?.prompt === '0' && entry.pricing?.completion === '0';
      return isRouter || hasFreeSuffix || zeroPriced;
    })
    .map((entry) => ({
      id: entry.id!,
      name: entry.name || entry.id!,
      contextLength: entry.context_length,
      supportsJsonMode: Array.isArray(entry.supported_parameters)
        ? entry.supported_parameters.includes('response_format')
        : undefined,
      ...(entry.id === 'openrouter/free'
        ? { note: 'Auto-routes to a live free model' }
        : {}),
    }));

  freeModels.sort((a, b) => {
    if (a.id === 'openrouter/free') return -1;
    if (b.id === 'openrouter/free') return 1;
    const jsonDiff = Number(Boolean(b.supportsJsonMode)) - Number(Boolean(a.supportsJsonMode));
    if (jsonDiff !== 0) return jsonDiff;
    return a.name.localeCompare(b.name);
  });

  return freeModels.length > 0 ? freeModels : [...OPENROUTER_FREE_MODELS];
}
