import { parseRetryAfterMs } from '@/ai/providers';
import { API_TIMEOUT_MS, isTimeoutError, withRequestTimeout } from '@/lib/http';
import type { GrabMailMessageSummary } from '@/lib/storage';
import {
  createPlainTextSnippet,
  toSafeEmailMarkdown,
  toSafePlainText,
} from '@/utils/markdown';

export const GRABMAIL_BASE_URL = 'https://grabmail.io/api/v1';
const FALLBACK_PUBLIC_DOMAINS = ['grabmail.io', 'mixozia.com', 'linqmail.com'];

export interface GrabMailDomainsResult {
  publicDomains: string[];
  premiumDomains: string[];
  premiumUnlocked: boolean;
}

export interface GrabMailMailboxResult {
  address: string;
  alias: string | null;
  count: number;
  next: string | null;
  messages: GrabMailMessageSummary[];
  rateLimitRemaining: number | null;
  dailyLimitRemaining: number | null;
}

export interface GrabMailMessageDetail {
  id: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  text: string;
  markdown: string;
  snippet: string;
}

export class GrabMailApiError extends Error {
  readonly status: number;
  readonly slug: string;
  readonly retryAfterMs?: number;

  constructor(message: string, status: number, slug: string, retryAfterMs?: number) {
    super(message);
    this.name = 'GrabMailApiError';
    this.status = status;
    this.slug = slug;
    this.retryAfterMs = retryAfterMs;
  }
}

function buildHeaders(apiKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (apiKey && apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return headers;
}

function parseIntHeader(res: Response, name: string): number | null {
  const raw = res.headers.get(name);
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

async function parseErrorResponse(res: Response): Promise<GrabMailApiError> {
  const retryAfterMs = parseRetryAfterMs(res);
  let slug = `http_${res.status}`;
  let message = `Temp mail request failed (${res.status}).`;

  try {
    const body = (await res.json()) as {
      error?: string;
      message?: string;
      hint?: string;
    };
    if (typeof body.error === 'string' && body.error.trim()) {
      slug = body.error.trim();
    }
    if (typeof body.message === 'string' && body.message.trim()) {
      message = body.message.trim();
    }
  } catch {
    // Keep generic message
  }

  if (res.status === 401) {
    message = 'Temp mail key is invalid or revoked (401).';
  } else if (res.status === 403 && slug === 'address_taken') {
    message = 'That temp mail address is already taken. Try another name.';
  } else if (res.status === 404 && slug === 'unknown_domain') {
    message = 'Temp mail domain is not supported.';
  } else if (res.status === 429) {
    const waitSec = retryAfterMs ? Math.ceil(retryAfterMs / 1000) : 10;
    message =
      slug === 'daily_limit_reached'
        ? `Temp mail daily limit reached. Retry in ${waitSec}s.`
        : `Temp mail rate limited. Retry in ${waitSec}s.`;
  }

  return new GrabMailApiError(message, res.status, slug, retryAfterMs);
}

async function runMailRequest<T>(
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  try {
    return await withRequestTimeout(
      API_TIMEOUT_MS.mail,
      run,
      'Temp mail request',
    );
  } catch (err) {
    if (isTimeoutError(err)) {
      throw new GrabMailApiError(err.message, 408, 'timeout');
    }
    throw err;
  }
}

export function generateRandomLocalPart(profileName?: string): string {
  const prefix = (profileName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 6);

  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(7);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }

  return prefix ? `${prefix}.${suffix}` : `sf${suffix}`;
}

export function normalizeEmailLocalPart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 32);
}

export async function fetchGrabMailDomains(
  apiKey?: string,
): Promise<GrabMailDomainsResult> {
  const data = await runMailRequest(async (signal) => {
    const res = await fetch(`${GRABMAIL_BASE_URL}/domains`, {
      method: 'GET',
      headers: buildHeaders(apiKey),
      signal,
    });

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }

    return (await res.json()) as {
      public?: unknown;
      premium?: { unlocked?: boolean; domains?: unknown };
    };
  });

  const publicDomains = Array.isArray(data.public)
    ? data.public.filter((d): d is string => typeof d === 'string' && d.includes('.'))
    : [...FALLBACK_PUBLIC_DOMAINS];

  const premiumDomains =
    data.premium?.unlocked && Array.isArray(data.premium.domains)
      ? data.premium.domains.filter(
          (d): d is string => typeof d === 'string' && d.includes('.'),
        )
      : [];

  return {
    publicDomains:
      publicDomains.length > 0 ? publicDomains : [...FALLBACK_PUBLIC_DOMAINS],
    premiumDomains,
    premiumUnlocked: Boolean(data.premium?.unlocked && premiumDomains.length > 0),
  };
}

const inFlightMailboxPolls = new Map<string, Promise<GrabMailMailboxResult>>();

export async function pollGrabMailMailbox(
  address: string,
  apiKey?: string,
  limit = 20,
): Promise<GrabMailMailboxResult> {
  const normalizedAddress = address.trim().toLowerCase();
  const dedupKey = `${normalizedAddress}|${apiKey ? 'auth' : 'pub'}|${limit}`;
  const existing = inFlightMailboxPolls.get(dedupKey);
  if (existing) return existing;

  const request = (async () => {
    const url = new URL(`${GRABMAIL_BASE_URL}/mailbox`);
    url.searchParams.set('address', normalizedAddress);
    url.searchParams.set('limit', String(Math.min(200, Math.max(1, limit))));

    const { payload, rateLimitRemaining, dailyLimitRemaining } =
      await runMailRequest(async (signal) => {
        const res = await fetch(url.toString(), {
          method: 'GET',
          headers: buildHeaders(apiKey),
          signal,
        });

        if (!res.ok) {
          throw await parseErrorResponse(res);
        }

        const parsed = (await res.json()) as {
          address?: string;
          alias?: string | null;
          count?: number;
          next?: string | null;
          messages?: Array<{
            id?: string;
            from?: string;
            subject?: string;
            date?: string;
            seen?: boolean;
            attachments?: number;
            expires_at?: string;
          }>;
        };

        return {
          payload: parsed,
          rateLimitRemaining: parseIntHeader(res, 'x-ratelimit-remaining'),
          dailyLimitRemaining: parseIntHeader(res, 'x-ratelimit-daily-remaining'),
        };
      });

    const messages: GrabMailMessageSummary[] = Array.isArray(payload.messages)
      ? payload.messages
          .filter((m): m is NonNullable<typeof m> & { id: string } => typeof m?.id === 'string')
          .map((m) => ({
            id: m.id,
            from: typeof m.from === 'string' ? m.from : 'Unknown sender',
            subject: typeof m.subject === 'string' && m.subject.trim() ? m.subject : '(No subject)',
            date: typeof m.date === 'string' ? m.date : '',
            seen: Boolean(m.seen),
            attachments: typeof m.attachments === 'number' ? m.attachments : 0,
            expiresAt: typeof m.expires_at === 'string' ? m.expires_at : undefined,
          }))
      : [];

    return {
      address: typeof payload.address === 'string' ? payload.address : normalizedAddress,
      alias: typeof payload.alias === 'string' && payload.alias ? payload.alias : null,
      count: typeof payload.count === 'number' ? payload.count : messages.length,
      next: typeof payload.next === 'string' ? payload.next : null,
      messages,
      rateLimitRemaining,
      dailyLimitRemaining,
    };
  })().finally(() => {
    inFlightMailboxPolls.delete(dedupKey);
  });

  inFlightMailboxPolls.set(dedupKey, request);
  return request;
}

export async function fetchGrabMailMessage(
  id: string,
  mailbox: string,
  apiKey?: string,
): Promise<GrabMailMessageDetail> {
  const url = new URL(`${GRABMAIL_BASE_URL}/message/${encodeURIComponent(id)}`);
  url.searchParams.set('mailbox', mailbox.trim().toLowerCase());

  const data = await runMailRequest(async (signal) => {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: buildHeaders(apiKey),
      signal,
    });

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }

    return (await res.json()) as {
      id?: string;
      from?: string;
      to?: string;
      subject?: string;
      date?: string;
      text?: string | null;
      html?: string | null;
    };
  });

  const subject =
    typeof data.subject === 'string' && data.subject.trim()
      ? data.subject
      : '(No subject)';
  const safeText = toSafePlainText(data.text, data.html);
  const safeMarkdown = toSafeEmailMarkdown(data.text, data.html);
  const snippet = createPlainTextSnippet(data.text, data.html);

  return {
    id: typeof data.id === 'string' ? data.id : id,
    from: typeof data.from === 'string' ? data.from : 'Unknown sender',
    to: typeof data.to === 'string' ? data.to : mailbox,
    subject,
    date: typeof data.date === 'string' ? data.date : '',
    text: safeText,
    markdown: safeMarkdown,
    snippet,
  };
}

export async function deleteGrabMailMessage(
  id: string,
  mailbox: string,
  apiKey?: string,
): Promise<void> {
  const url = new URL(`${GRABMAIL_BASE_URL}/message/${encodeURIComponent(id)}`);
  url.searchParams.set('mailbox', mailbox.trim().toLowerCase());

  await runMailRequest(async (signal) => {
    const res = await fetch(url.toString(), {
      method: 'DELETE',
      headers: buildHeaders(apiKey),
      signal,
    });

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
  });
}
