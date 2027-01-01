export type ProviderName = 'openrouter' | 'custom';

export interface SmartAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderSettings {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export type ProviderConfigsMap = Record<ProviderName, ProviderSettings>;

export interface OpenRouterModelOption {
  id: string;
  name: string;
  contextLength?: number;
  supportsJsonMode?: boolean;
  note?: string;
}

export interface ResolvedAIConfig {
  provider: ProviderName;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface SmartAIResponse {
  success: boolean;
  data?: string;
  message?: string;
  errorCode?: string | number;
  retryAfterMs?: number;
  latencyMs?: number;
}

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  models?: string[];
}
