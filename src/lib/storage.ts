import { storage } from '#imports';
import {
  OpenRouterModelOption,
  ProviderConfigsMap,
  ProviderName,
  ProviderSettings,
} from '@/ai/types';
import {
  INPUT_LIMITS,
  sanitizePlainText,
  validateOptionalEmail,
} from '@/utils/validation';

export type ProfileAccent = 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';
export type ProfileMode = 'custom' | 'random';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface UserProfile {
  id: string;
  name: string;
  mode: ProfileMode;
  userInfo: string;
  tempEmail?: string;
  useTempEmail?: boolean;
  accent: ProfileAccent;
  updatedAt: number;
}

export interface SmartFormPreferences {
  theme: ThemeMode;
  autoFillTempEmail: boolean;
}

export type MailPollStatus = 'idle' | 'rate_limited' | 'error';

export interface GrabMailMessageSummary {
  id: string;
  from: string;
  subject: string;
  date: string;
  seen: boolean;
  attachments: number;
  expiresAt?: string;
  snippet?: string;
  text?: string;
  markdown?: string;
}

export interface GrabMailState {
  address: string;
  alias: string | null;
  useAliasForAutofill: boolean;
  domain: string;
  availableDomains: string[];
  premiumDomains: string[];
  apiKey: string;
  pollStatus: MailPollStatus;
  lastCheckedAt: number | null;
  consecutiveErrors: number;
  statusMessage: string | null;
  retryAfterUntil: number | null;
  rateLimitRemaining: number | null;
  dailyLimitRemaining: number | null;
  messages: GrabMailMessageSummary[];
}

export interface PersistedRateLimitState {
  aiRequestTimestamps: number[];
  aiRetryUntil: number | null;
  mailLastRequestAt: number | null;
  mailLastMailbox?: string | null;
  mailRetryUntil: number | null;
}

export interface LastFillSummary {
  timestamp: number;
  tabHost: string;
  filledCount: number;
  profileName: string;
  provider: ProviderName;
}

export interface OpenRouterModelsCache {
  fetchedAt: number;
  models: OpenRouterModelOption[];
}

export const RANDOM_PROFILE_ID = 'prof_random';

export const DEFAULT_PROVIDER_MODELS: Record<ProviderName, string> = {
  openrouter: 'openrouter/free',
  custom: '',
};

export const DEFAULT_PROVIDER_CONFIGS: ProviderConfigsMap = {
  openrouter: { apiKey: '', model: DEFAULT_PROVIDER_MODELS.openrouter },
  custom: {
    apiKey: '',
    model: '',
    baseUrl: 'http://localhost:11434/v1',
  },
};

export const DEFAULT_PREFERENCES: SmartFormPreferences = {
  theme: 'system',
  autoFillTempEmail: true,
};

export const DEFAULT_GRABMAIL_DOMAIN = 'grabmail.io';
export const DEFAULT_GRABMAIL_DOMAINS = [DEFAULT_GRABMAIL_DOMAIN];

export function generatePersistentGrabMailAddress(): string {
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
  return `sf${suffix}@${DEFAULT_GRABMAIL_DOMAIN}`;
}

export const DEFAULT_MAIL_STATE: GrabMailState = {
  address: '',
  alias: null,
  useAliasForAutofill: false,
  domain: DEFAULT_GRABMAIL_DOMAIN,
  availableDomains: DEFAULT_GRABMAIL_DOMAINS,
  premiumDomains: [],
  apiKey: '',
  pollStatus: 'idle',
  lastCheckedAt: null,
  consecutiveErrors: 0,
  statusMessage: null,
  retryAfterUntil: null,
  rateLimitRemaining: null,
  dailyLimitRemaining: null,
  messages: [],
};

export const DEFAULT_RATE_LIMIT_STATE: PersistedRateLimitState = {
  aiRequestTimestamps: [],
  aiRetryUntil: null,
  mailLastRequestAt: null,
  mailLastMailbox: null,
  mailRetryUntil: null,
};

export const STORAGE_KEYS = {
  schemaVersion: 'local:schemaVersion',
  installDate: 'local:installDate',
  provider: 'local:provider',
  providerConfigs: 'local:providerConfigs',
  openrouterFreeModels: 'local:openrouterFreeModels',
  profiles: 'local:profiles',
  activeProfileId: 'local:activeProfileId',
  preferences: 'local:preferences',
  mailState: 'local:mailState',
  rateLimitState: 'local:rateLimitState',
  lastFillSummary: 'local:lastFillSummary',
  legacyApiKey: 'local:apiKey',
  legacyUserInfo: 'local:userInfo',
} as const;

export function normalizeProviderName(value: unknown): ProviderName {
  return value === 'custom' ? 'custom' : 'openrouter';
}

export function createProfileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `prof_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createRandomProfile(): UserProfile {
  return {
    id: RANDOM_PROFILE_ID,
    name: 'Random Data',
    mode: 'random',
    userInfo: 'Generates fresh realistic details on every form fill.',
    accent: 'emerald',
    updatedAt: 0,
  };
}

export function createDefaultProfile(userInfo = '', name = 'Default Profile'): UserProfile {
  return {
    id: 'prof_default',
    name,
    mode: 'custom',
    userInfo,
    accent: 'blue',
    updatedAt: Date.now(),
  };
}

function mergeProviderConfigs(raw: unknown): ProviderConfigsMap {
  const base: ProviderConfigsMap = {
    openrouter: { ...DEFAULT_PROVIDER_CONFIGS.openrouter },
    custom: { ...DEFAULT_PROVIDER_CONFIGS.custom },
  };

  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<Record<ProviderName, Partial<ProviderSettings>>>;

  for (const key of ['openrouter', 'custom'] as const) {
    const entry = obj[key];
    if (!entry || typeof entry !== 'object') continue;
    const cleanApiKey =
      typeof entry.apiKey === 'string'
        ? sanitizePlainText(entry.apiKey, INPUT_LIMITS.apiKeyMax, false)
        : base[key].apiKey;
    const cleanModel =
      typeof entry.model === 'string' && entry.model.trim().length > 0
        ? sanitizePlainText(entry.model, INPUT_LIMITS.modelIdMax, false)
        : base[key].model;
    const cleanBaseUrl =
      typeof entry.baseUrl === 'string' && entry.baseUrl.trim().length > 0
        ? sanitizePlainText(entry.baseUrl, INPUT_LIMITS.baseUrlMax, false)
        : base.custom.baseUrl;

    base[key] = {
      apiKey: cleanApiKey,
      model: cleanModel,
      ...(key === 'custom' ? { baseUrl: cleanBaseUrl } : {}),
    };
  }

  return base;
}

function normalizeProfiles(raw: unknown): UserProfile[] {
  if (!Array.isArray(raw)) return [];
  const validAccents = new Set<ProfileAccent>(['blue', 'emerald', 'amber', 'rose', 'slate']);

  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, INPUT_LIMITS.maxProfiles)
    .map((item, idx) => {
      const id = typeof item.id === 'string' && item.id.trim() ? item.id : `prof_${idx + 1}`;
      const isRandom = id === RANDOM_PROFILE_ID || item.mode === 'random';
      const cleanName = isRandom
        ? 'Random Data'
        : typeof item.name === 'string' && item.name.trim()
          ? sanitizePlainText(item.name, INPUT_LIMITS.profileNameMax, false).trim() ||
            `Profile ${idx + 1}`
          : `Profile ${idx + 1}`;
      const cleanUserInfo =
        typeof item.userInfo === 'string'
          ? sanitizePlainText(item.userInfo, INPUT_LIMITS.profileUserInfoMax, true)
          : '';
      const emailCheck =
        typeof item.tempEmail === 'string' && item.tempEmail.trim()
          ? validateOptionalEmail(item.tempEmail)
          : null;

      return {
        id,
        name: cleanName,
        mode: isRandom ? 'random' : 'custom',
        userInfo: cleanUserInfo,
        ...(emailCheck?.valid && emailCheck.sanitized
          ? { tempEmail: emailCheck.sanitized }
          : {}),
        ...(typeof item.useTempEmail === 'boolean'
          ? { useTempEmail: item.useTempEmail }
          : {}),
        accent: validAccents.has(item.accent as ProfileAccent)
          ? (item.accent as ProfileAccent)
          : isRandom
            ? 'emerald'
            : 'blue',
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      };
    });
}

function ensureBuiltInRandomProfile(profiles: UserProfile[]): UserProfile[] {
  if (profiles.some((p) => p.id === RANDOM_PROFILE_ID || p.mode === 'random')) {
    return profiles;
  }
  return [...profiles, createRandomProfile()];
}

let migrationInFlight: Promise<void> | null = null;

/**
 * Non-destructive one-time migration from v1.1 single-config storage into v2.0 schemas.
 */
export async function ensureStorageMigrated(): Promise<void> {
  if (migrationInFlight) return migrationInFlight;

  migrationInFlight = (async () => {
    const version = await storage.getItem<number>(STORAGE_KEYS.schemaVersion);
    const [
      existingProvider,
      existingConfigs,
      existingProfiles,
      existingActiveProfileId,
      existingPreferences,
      existingMailState,
      legacyApiKey,
      legacyUserInfo,
    ] = await Promise.all([
      storage.getItem<string>(STORAGE_KEYS.provider),
      storage.getItem<ProviderConfigsMap>(STORAGE_KEYS.providerConfigs),
      storage.getItem<UserProfile[]>(STORAGE_KEYS.profiles),
      storage.getItem<string>(STORAGE_KEYS.activeProfileId),
      storage.getItem<SmartFormPreferences>(STORAGE_KEYS.preferences),
      storage.getItem<GrabMailState>(STORAGE_KEYS.mailState),
      storage.getItem<string>(STORAGE_KEYS.legacyApiKey),
      storage.getItem<string>(STORAGE_KEYS.legacyUserInfo),
    ]);

    const provider = normalizeProviderName(existingProvider);
    const mergedConfigs = mergeProviderConfigs(existingConfigs);

    if (typeof version !== 'number' || version < 2) {
      if (
        typeof legacyApiKey === 'string' &&
        legacyApiKey.trim().startsWith('sk-or-') &&
        !mergedConfigs.openrouter.apiKey.trim()
      ) {
        mergedConfigs.openrouter.apiKey = legacyApiKey.trim();
      }
    }

    let profiles = normalizeProfiles(existingProfiles);
    if (profiles.length === 0) {
      const initialInfo = typeof legacyUserInfo === 'string' ? legacyUserInfo : '';
      profiles = [createDefaultProfile(initialInfo), createRandomProfile()];
    } else {
      profiles = ensureBuiltInRandomProfile(profiles);
    }

    const activeProfileId =
      typeof existingActiveProfileId === 'string' &&
      profiles.some((p) => p.id === existingActiveProfileId)
        ? existingActiveProfileId
        : profiles[0].id;

    const preferences: SmartFormPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(existingPreferences && typeof existingPreferences === 'object' ? existingPreferences : {}),
    };

    const existingAddress =
      typeof existingMailState?.address === 'string'
        ? existingMailState.address.trim()
        : '';

    const rawPollStatus = existingMailState?.pollStatus;
    const pollStatus: MailPollStatus =
      rawPollStatus === 'rate_limited' || rawPollStatus === 'error'
        ? rawPollStatus
        : 'idle';

    const mailState: GrabMailState = {
      ...DEFAULT_MAIL_STATE,
      ...(existingMailState && typeof existingMailState === 'object' ? existingMailState : {}),
      address: existingAddress || generatePersistentGrabMailAddress(),
      domain: DEFAULT_GRABMAIL_DOMAIN,
      useAliasForAutofill: false,
      availableDomains: DEFAULT_GRABMAIL_DOMAINS,
      pollStatus,
    };

    await Promise.all([
      storage.setItem(STORAGE_KEYS.provider, provider),
      storage.setItem(STORAGE_KEYS.providerConfigs, mergedConfigs),
      storage.setItem(STORAGE_KEYS.profiles, profiles),
      storage.setItem(STORAGE_KEYS.activeProfileId, activeProfileId),
      storage.setItem(STORAGE_KEYS.preferences, preferences),
      storage.setItem(STORAGE_KEYS.mailState, mailState),
      storage.setItem(STORAGE_KEYS.schemaVersion, 2),
    ]);
  })().finally(() => {
    migrationInFlight = null;
  });

  return migrationInFlight;
}

export async function getActiveProviderConfig(): Promise<{
  provider: ProviderName;
  config: ProviderSettings;
  allConfigs: ProviderConfigsMap;
}> {
  await ensureStorageMigrated();
  const [rawProvider, rawConfigs] = await Promise.all([
    storage.getItem<ProviderName>(STORAGE_KEYS.provider),
    storage.getItem<ProviderConfigsMap>(STORAGE_KEYS.providerConfigs),
  ]);
  const provider = normalizeProviderName(rawProvider);
  const allConfigs = mergeProviderConfigs(rawConfigs);
  return {
    provider,
    config: allConfigs[provider],
    allConfigs,
  };
}

export async function getProfilesState(): Promise<{
  profiles: UserProfile[];
  activeProfileId: string;
  activeProfile: UserProfile;
}> {
  await ensureStorageMigrated();
  const [rawProfiles, rawActiveId] = await Promise.all([
    storage.getItem<UserProfile[]>(STORAGE_KEYS.profiles),
    storage.getItem<string>(STORAGE_KEYS.activeProfileId),
  ]);

  let profiles = ensureBuiltInRandomProfile(normalizeProfiles(rawProfiles));
  if (profiles.length === 1 && profiles[0].mode === 'random') {
    profiles = [createDefaultProfile(''), profiles[0]];
  }
  await storage.setItem(STORAGE_KEYS.profiles, profiles);

  const activeProfile =
    profiles.find((p) => p.id === rawActiveId) ?? profiles[0];

  if (activeProfile.id !== rawActiveId) {
    await storage.setItem(STORAGE_KEYS.activeProfileId, activeProfile.id);
  }

  return {
    profiles,
    activeProfileId: activeProfile.id,
    activeProfile,
  };
}

export async function getPreferences(): Promise<SmartFormPreferences> {
  await ensureStorageMigrated();
  const raw = await storage.getItem<SmartFormPreferences>(STORAGE_KEYS.preferences);
  return {
    ...DEFAULT_PREFERENCES,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
}

export async function getMailState(): Promise<GrabMailState> {
  await ensureStorageMigrated();
  const raw = await storage.getItem<GrabMailState>(STORAGE_KEYS.mailState);
  const existingAddress =
    typeof raw?.address === 'string' ? raw.address.trim() : '';

  const rawPollStatus = raw?.pollStatus;
  const pollStatus: MailPollStatus =
    rawPollStatus === 'rate_limited' || rawPollStatus === 'error'
      ? rawPollStatus
      : 'idle';

  const hydrated: GrabMailState = {
    ...DEFAULT_MAIL_STATE,
    ...(raw && typeof raw === 'object' ? raw : {}),
    address: existingAddress || generatePersistentGrabMailAddress(),
    domain: DEFAULT_GRABMAIL_DOMAIN,
    useAliasForAutofill: false,
    availableDomains: DEFAULT_GRABMAIL_DOMAINS,
    pollStatus,
  };

  if (!existingAddress) {
    await storage.setItem(STORAGE_KEYS.mailState, hydrated);
  }

  return hydrated;
}

export async function updateMailState(
  updater: Partial<GrabMailState> | ((prev: GrabMailState) => GrabMailState),
): Promise<GrabMailState> {
  const prev = await getMailState();
  const next =
    typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
  await storage.setItem(STORAGE_KEYS.mailState, next);
  return next;
}

export function extractEmailFromText(text: string): string {
  const match = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  return match ? match[0].trim() : '';
}

export interface ResolvedFillEmail {
  email: string;
  source: 'temp_mail' | 'profile_email' | 'none';
}

export function resolveActiveFillEmail(
  profile: Pick<UserProfile, 'mode' | 'tempEmail' | 'userInfo' | 'useTempEmail'>,
  grabMailAddress: string,
  autoFillTempEmail: boolean,
): ResolvedFillEmail {
  const tempMail = grabMailAddress.trim();

  if (profile.mode === 'random') {
    return autoFillTempEmail && tempMail
      ? { email: tempMail, source: 'temp_mail' }
      : { email: '', source: 'none' };
  }

  if (profile.useTempEmail) {
    return tempMail
      ? { email: tempMail, source: 'temp_mail' }
      : { email: '', source: 'none' };
  }

  const profileEmail =
    profile.tempEmail?.trim() || extractEmailFromText(profile.userInfo || '');
  if (profileEmail) {
    return { email: profileEmail, source: 'profile_email' };
  }

  if (tempMail) {
    return { email: tempMail, source: 'temp_mail' };
  }

  return { email: '', source: 'none' };
}

export async function getRateLimitState(): Promise<PersistedRateLimitState> {
  const raw = await storage.getItem<PersistedRateLimitState>(STORAGE_KEYS.rateLimitState);
  return {
    aiRequestTimestamps: Array.isArray(raw?.aiRequestTimestamps)
      ? raw.aiRequestTimestamps
      : [],
    aiRetryUntil: typeof raw?.aiRetryUntil === 'number' ? raw.aiRetryUntil : null,
    mailLastRequestAt:
      typeof raw?.mailLastRequestAt === 'number' ? raw.mailLastRequestAt : null,
    mailLastMailbox:
      typeof raw?.mailLastMailbox === 'string' ? raw.mailLastMailbox : null,
    mailRetryUntil:
      typeof raw?.mailRetryUntil === 'number' ? raw.mailRetryUntil : null,
  };
}

export async function setRateLimitState(next: PersistedRateLimitState): Promise<void> {
  await storage.setItem(STORAGE_KEYS.rateLimitState, next);
}
