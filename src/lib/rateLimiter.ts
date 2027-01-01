import {
  getRateLimitState,
  PersistedRateLimitState,
  setRateLimitState,
} from '@/lib/storage';

export interface RateLimitCheckResult {
  allowed: boolean;
  waitMs: number;
  reason?: 'cooldown' | 'window_cap' | 'upstream_429' | 'mail_cooldown' | 'mail_backoff';
  message?: string;
}

export interface RateLimitSnapshot {
  aiWaitMs: number;
  aiRetryUntil: number | null;
  mailWaitMs: number;
  mailRetryUntil: number | null;
}

// Internal anti-misuse & rate-limit guards (not user-configurable)
const ONE_MINUTE_MS = 60_000;
const AI_COOLDOWN_MS = 4_000;
const AI_MAX_PER_MINUTE = 10;
const BYPASS_LOCALHOST_RATE_LIMIT = true;
const MAIL_POLL_INTERVAL_MS = 5_000;
const MAIL_MANUAL_COOLDOWN_MS = 3_000;

function formatWaitSeconds(waitMs: number): string {
  const secs = Math.max(1, Math.ceil(waitMs / 1000));
  return `${secs}s`;
}

function pruneAiWindow(timestamps: number[], now: number): number[] {
  return timestamps.filter((ts) => now - ts < ONE_MINUTE_MS);
}

export async function getRateLimitSnapshot(
  isLocalhost = false,
): Promise<RateLimitSnapshot> {
  const state = await getRateLimitState();
  const now = Date.now();
  const recent = pruneAiWindow(state.aiRequestTimestamps, now);

  let aiWaitMs = 0;
  if (state.aiRetryUntil && state.aiRetryUntil > now) {
    aiWaitMs = state.aiRetryUntil - now;
  } else if (!(isLocalhost && BYPASS_LOCALHOST_RATE_LIMIT)) {
    const last = recent[recent.length - 1];
    if (last && now - last < AI_COOLDOWN_MS) {
      aiWaitMs = Math.max(aiWaitMs, AI_COOLDOWN_MS - (now - last));
    }
    if (recent.length >= AI_MAX_PER_MINUTE && recent[0]) {
      aiWaitMs = Math.max(aiWaitMs, ONE_MINUTE_MS - (now - recent[0]));
    }
  }

  let mailWaitMs = 0;
  if (state.mailRetryUntil && state.mailRetryUntil > now) {
    mailWaitMs = state.mailRetryUntil - now;
  } else if (state.mailLastRequestAt && now - state.mailLastRequestAt < MAIL_POLL_INTERVAL_MS) {
    mailWaitMs = MAIL_POLL_INTERVAL_MS - (now - state.mailLastRequestAt);
  }

  return {
    aiWaitMs,
    aiRetryUntil: state.aiRetryUntil && state.aiRetryUntil > now ? state.aiRetryUntil : null,
    mailWaitMs,
    mailRetryUntil:
      state.mailRetryUntil && state.mailRetryUntil > now ? state.mailRetryUntil : null,
  };
}

export async function checkAndReserveAiSlot(
  isLocalhost: boolean,
): Promise<RateLimitCheckResult> {
  const state = await getRateLimitState();
  const now = Date.now();
  const recent = pruneAiWindow(state.aiRequestTimestamps, now);

  if (state.aiRetryUntil && state.aiRetryUntil > now) {
    const waitMs = state.aiRetryUntil - now;
    return {
      allowed: false,
      waitMs,
      reason: 'upstream_429',
      message: `Rate limited — try again in ${formatWaitSeconds(waitMs)}.`,
    };
  }

  const bypass = isLocalhost && BYPASS_LOCALHOST_RATE_LIMIT;

  if (!bypass) {
    const lastTs = recent[recent.length - 1];
    if (lastTs && now - lastTs < AI_COOLDOWN_MS) {
      const waitMs = AI_COOLDOWN_MS - (now - lastTs);
      return {
        allowed: false,
        waitMs,
        reason: 'cooldown',
        message: `Rate limited — wait ${formatWaitSeconds(waitMs)} before filling again.`,
      };
    }

    if (recent.length >= AI_MAX_PER_MINUTE && recent[0]) {
      const waitMs = ONE_MINUTE_MS - (now - recent[0]);
      return {
        allowed: false,
        waitMs,
        reason: 'window_cap',
        message: `Rate limit reached — try again in ${formatWaitSeconds(waitMs)}.`,
      };
    }
  }

  const nextTimestamps = [...recent, now];
  const nextState: PersistedRateLimitState = {
    ...state,
    aiRequestTimestamps: nextTimestamps,
    aiRetryUntil: null,
  };
  await setRateLimitState(nextState);

  return {
    allowed: true,
    waitMs: 0,
  };
}

export async function recordAiUpstream429(retryAfterMs?: number): Promise<number> {
  const state = await getRateLimitState();
  const now = Date.now();
  const boundedDelay = Math.min(120_000, Math.max(3_000, retryAfterMs ?? 10_000));
  const retryUntil = now + boundedDelay;

  await setRateLimitState({
    ...state,
    aiRetryUntil: retryUntil,
  });

  return boundedDelay;
}

export async function checkAndReserveMailSlot(
  isManualRefresh = false,
  mailbox?: string,
): Promise<RateLimitCheckResult> {
  const state = await getRateLimitState();
  const now = Date.now();
  const normalizedMailbox = mailbox?.trim().toLowerCase() || null;

  if (state.mailRetryUntil && state.mailRetryUntil > now) {
    const waitMs = state.mailRetryUntil - now;
    return {
      allowed: false,
      waitMs,
      reason: 'mail_backoff',
      message: `Temp mail rate limited — retry in ${formatWaitSeconds(waitMs)}.`,
    };
  }

  const sameMailbox =
    !normalizedMailbox ||
    !state.mailLastMailbox ||
    state.mailLastMailbox === normalizedMailbox;
  const minGap = isManualRefresh ? MAIL_MANUAL_COOLDOWN_MS : MAIL_POLL_INTERVAL_MS;
  if (sameMailbox && state.mailLastRequestAt && now - state.mailLastRequestAt < minGap) {
    const waitMs = minGap - (now - state.mailLastRequestAt);
    return {
      allowed: false,
      waitMs,
      reason: 'mail_cooldown',
      message: `Mail checked recently — try again in ${formatWaitSeconds(waitMs)}.`,
    };
  }

  await setRateLimitState({
    ...state,
    mailLastRequestAt: now,
    mailLastMailbox: normalizedMailbox,
    mailRetryUntil: null,
  });

  return {
    allowed: true,
    waitMs: 0,
  };
}

export async function recordMailBackoff(
  consecutiveErrors: number,
  explicitRetryAfterMs?: number,
): Promise<{ backoffMs: number; retryUntil: number }> {
  const state = await getRateLimitState();
  const now = Date.now();
  const exponentialMs = Math.min(40_000, 5_000 * Math.pow(2, Math.max(0, consecutiveErrors - 1)));
  const backoffMs = Math.min(
    120_000,
    Math.max(5_000, explicitRetryAfterMs ?? exponentialMs),
  );
  const retryUntil = now + backoffMs;

  await setRateLimitState({
    ...state,
    mailRetryUntil: retryUntil,
  });

  return { backoffMs, retryUntil };
}

export async function clearMailBackoff(): Promise<void> {
  const state = await getRateLimitState();
  if (!state.mailRetryUntil) return;
  await setRateLimitState({
    ...state,
    mailRetryUntil: null,
  });
}
