import { normalizeOpenAICompatibleBaseUrl } from '@/ai/providers';
import type { ProviderName } from '@/ai/types';

export const INPUT_LIMITS = {
  profileNameMin: 1,
  profileNameMax: 40,
  profileUserInfoMax: 1500,
  profileEmailMax: 120,
  maxProfiles: 15,
  grabMailLocalMin: 2,
  grabMailLocalMax: 32,
  apiKeyMax: 256,
  baseUrlMax: 200,
  modelIdMax: 120,
  aiOutputValueMax: 2000,
  pageHeadingMax: 200,
} as const;

export interface ValidationResult {
  valid: boolean;
  sanitized: string;
  error?: string;
}

const SCRIPT_BLOCK_PATTERN = /<\s*\/?\s*(?:script|iframe|object|embed|svg|style|link|meta|base|form|img|video|audio|body|html)\b|<!--|-->|<\s*\/?\s*[a-z][a-z0-9-]*(?:\s[^>]*)?>|\b(?:javascript|vbscript)\s*:|\bdata\s*:\s*text\/html|(?:^|[\s"'`<;/])on[a-z]{2,20}\s*=/i;
const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const MODEL_ID_PATTERN = /^[a-zA-Z0-9._:/-]+$/;
const GRABMAIL_LOCAL_PATTERN = /^[a-z0-9][a-z0-9._-]{0,30}[a-z0-9]$/;

export function containsUnsafeMarkup(value: string): boolean {
  if (!value) return false;
  if (value.includes('\0')) return true;
  return SCRIPT_BLOCK_PATTERN.test(value);
}

export function stripControlChars(
  value: string,
  preserveNewlines = false,
): string {
  if (!value) return '';
  if (preserveNewlines) {
    return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }
  return value.replace(/[\x00-\x1F\x7F]/g, '');
}

export function sanitizePlainText(
  value: string,
  maxLen: number,
  preserveNewlines = true,
): string {
  const withoutControl = stripControlChars(value, preserveNewlines);
  const cleaned = withoutControl
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?>/gi, '')
    .replace(/\b(?:javascript|vbscript)\s*:/gi, '')
    .replace(/\bdata\s*:\s*text\/html/gi, '')
    .replace(/(^|[\s"'`;/])on[a-z]{2,20}\s*=/gi, '$1');

  return cleaned.slice(0, maxLen);
}

export function validateProfileName(raw: string): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: sanitizePlainText(raw, INPUT_LIMITS.profileNameMax, false).trim(),
      error: 'HTML tags and script code are not allowed.',
    };
  }
  const trimmed = stripControlChars(raw, false).replace(/\s+/g, ' ').trim();
  if (trimmed.length < INPUT_LIMITS.profileNameMin) {
    return {
      valid: false,
      sanitized: '',
      error: 'Profile name is required.',
    };
  }
  if (trimmed.length > INPUT_LIMITS.profileNameMax) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, INPUT_LIMITS.profileNameMax),
      error: `Profile name cannot exceed ${INPUT_LIMITS.profileNameMax} characters.`,
    };
  }
  return { valid: true, sanitized: trimmed };
}

export function validateProfileUserInfo(raw: string): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: sanitizePlainText(raw, INPUT_LIMITS.profileUserInfoMax, true),
      error: 'HTML tags, <script>, and executable URLs are not allowed.',
    };
  }
  const cleaned = stripControlChars(raw, true);
  if (cleaned.length > INPUT_LIMITS.profileUserInfoMax) {
    return {
      valid: false,
      sanitized: cleaned.slice(0, INPUT_LIMITS.profileUserInfoMax),
      error: `Profile data cannot exceed ${INPUT_LIMITS.profileUserInfoMax} characters.`,
    };
  }
  return { valid: true, sanitized: cleaned };
}

export function validateOptionalEmail(raw: string): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Script or HTML characters are not allowed in email.',
    };
  }
  const trimmed = stripControlChars(raw, false).trim();
  if (!trimmed) {
    return { valid: true, sanitized: '' };
  }
  if (trimmed.length > INPUT_LIMITS.profileEmailMax) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, INPUT_LIMITS.profileEmailMax),
      error: `Email cannot exceed ${INPUT_LIMITS.profileEmailMax} characters.`,
    };
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'Enter a valid email address.',
    };
  }
  return { valid: true, sanitized: trimmed };
}

export function validateGrabMailLocalPart(raw: string): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Script and HTML characters are not allowed.',
    };
  }
  const clean = stripControlChars(raw, false)
    .trim()
    .toLowerCase()
    .replace(/^[._-]+|[._-]+$/g, '');

  if (clean.length < INPUT_LIMITS.grabMailLocalMin) {
    return {
      valid: false,
      sanitized: clean,
      error: `Enter at least ${INPUT_LIMITS.grabMailLocalMin} characters.`,
    };
  }
  if (clean.length > INPUT_LIMITS.grabMailLocalMax) {
    return {
      valid: false,
      sanitized: clean.slice(0, INPUT_LIMITS.grabMailLocalMax),
      error: `Temp mail name cannot exceed ${INPUT_LIMITS.grabMailLocalMax} characters.`,
    };
  }
  if (clean.includes('..') || !GRABMAIL_LOCAL_PATTERN.test(clean)) {
    return {
      valid: false,
      sanitized: clean,
      error: 'Use lowercase letters, numbers, dots, underscores, or hyphens.',
    };
  }
  return { valid: true, sanitized: clean };
}

export function validateBaseUrl(raw: string): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Script or HTML characters are not allowed in Base URL.',
    };
  }
  const trimmed = stripControlChars(raw, false).trim();
  if (!trimmed) {
    return {
      valid: false,
      sanitized: '',
      error: 'Enter a Base URL (for example http://localhost:11434/v1).',
    };
  }
  if (trimmed.length > INPUT_LIMITS.baseUrlMax) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, INPUT_LIMITS.baseUrlMax),
      error: `Base URL cannot exceed ${INPUT_LIMITS.baseUrlMax} characters.`,
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'Base URL cannot contain spaces.',
    };
  }
  try {
    const normalized = normalizeOpenAICompatibleBaseUrl(trimmed);
    return { valid: true, sanitized: normalized };
  } catch (err) {
    return {
      valid: false,
      sanitized: trimmed,
      error: err instanceof Error ? err.message : 'Enter a valid http:// or https:// URL.',
    };
  }
}

export function validateApiKey(
  raw: string,
  provider: ProviderName,
  required: boolean,
): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Script or HTML characters are not allowed in API key.',
    };
  }
  const trimmed = stripControlChars(raw, false).trim();
  if (!trimmed) {
    return required
      ? { valid: false, sanitized: '', error: 'API key is required.' }
      : { valid: true, sanitized: '' };
  }
  if (trimmed.length > INPUT_LIMITS.apiKeyMax) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, INPUT_LIMITS.apiKeyMax),
      error: `API key cannot exceed ${INPUT_LIMITS.apiKeyMax} characters.`,
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'API key cannot contain spaces.',
    };
  }
  if (provider === 'openrouter' && trimmed.length >= 8 && !trimmed.startsWith('sk-or-')) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'OpenRouter API keys start with sk-or-.',
    };
  }
  return { valid: true, sanitized: trimmed };
}

export function validateModelId(raw: string, required: boolean): ValidationResult {
  if (containsUnsafeMarkup(raw)) {
    return {
      valid: false,
      sanitized: '',
      error: 'Script or HTML characters are not allowed in model ID.',
    };
  }
  const trimmed = stripControlChars(raw, false).trim();
  if (!trimmed) {
    return required
      ? { valid: false, sanitized: '', error: 'Model ID is required.' }
      : { valid: true, sanitized: '' };
  }
  if (trimmed.length > INPUT_LIMITS.modelIdMax) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, INPUT_LIMITS.modelIdMax),
      error: `Model ID cannot exceed ${INPUT_LIMITS.modelIdMax} characters.`,
    };
  }
  if (!MODEL_ID_PATTERN.test(trimmed)) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'Model ID may only use letters, numbers, and . _ : / -',
    };
  }
  return { valid: true, sanitized: trimmed };
}
