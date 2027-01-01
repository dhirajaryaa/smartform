import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { browser, storage } from '#imports';
import { OPENROUTER_FREE_MODELS } from '@/ai/providers';
import {
  ConnectionTestResult,
  OpenRouterModelOption,
  ProviderConfigsMap,
  ProviderName,
  ProviderSettings,
  ResolvedAIConfig,
} from '@/ai/types';
import { RateLimitSnapshot } from '@/lib/rateLimiter';
import {
  createDefaultProfile,
  createProfileId,
  DEFAULT_MAIL_STATE,
  DEFAULT_PREFERENCES,
  DEFAULT_PROVIDER_CONFIGS,
  ensureStorageMigrated,
  getActiveProviderConfig,
  getMailState,
  getPreferences,
  getProfilesState,
  GrabMailState,
  LastFillSummary,
  normalizeProviderName,
  OpenRouterModelsCache,
  ProfileAccent,
  RANDOM_PROFILE_ID,
  SmartFormPreferences,
  STORAGE_KEYS,
  UserProfile,
} from '@/lib/storage';
import {
  INPUT_LIMITS,
  sanitizePlainText,
  validateOptionalEmail,
  validateProfileName,
  validateProfileUserInfo,
} from '@/utils/validation';

export interface CreateProfileInput {
  name: string;
  userInfo: string;
  tempEmail?: string;
  useTempEmail?: boolean;
  accent?: ProfileAccent;
}

function useFormData() {
  const [provider, setProviderState] = useState<ProviderName>('openrouter');
  const [providerConfigs, setProviderConfigs] =
    useState<ProviderConfigsMap>(DEFAULT_PROVIDER_CONFIGS);
  const [openrouterModels, setOpenrouterModels] = useState<OpenRouterModelOption[]>([
    ...OPENROUTER_FREE_MODELS,
  ]);
  const [profiles, setProfiles] = useState<UserProfile[]>([createDefaultProfile('')]);
  const [activeProfileId, setActiveProfileId] = useState<string>('prof_default');
  const [preferences, setPreferencesState] =
    useState<SmartFormPreferences>(DEFAULT_PREFERENCES);
  const preferencesRef = useRef<SmartFormPreferences>(DEFAULT_PREFERENCES);
  const [mailState, setMailState] = useState<GrabMailState>(DEFAULT_MAIL_STATE);
  const [lastFillSummary, setLastFillSummary] = useState<LastFillSummary | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const hydrateAll = useCallback(async () => {
    await ensureStorageMigrated();
    const [
      providerData,
      profilesData,
      prefsData,
      mailData,
      orCache,
      lastFill,
    ] = await Promise.all([
      getActiveProviderConfig(),
      getProfilesState(),
      getPreferences(),
      getMailState(),
      storage.getItem<OpenRouterModelsCache>(STORAGE_KEYS.openrouterFreeModels),
      storage.getItem<LastFillSummary>(STORAGE_KEYS.lastFillSummary),
    ]);

    setProviderState(providerData.provider);
    setProviderConfigs(providerData.allConfigs);
    setProfiles(profilesData.profiles);
    setActiveProfileId(profilesData.activeProfileId);
    preferencesRef.current = prefsData;
    setPreferencesState(prefsData);
    setMailState(mailData);
    setLastFillSummary(lastFill ?? null);

    if (orCache && Array.isArray(orCache.models) && orCache.models.length > 0) {
      setOpenrouterModels(orCache.models);
    }
  }, []);

  useEffect(() => {
    let active = true;

    void hydrateAll()
      .catch(() => {
        // Fallback safely if opened outside extension storage context
      })
      .finally(() => {
        if (active) setIsLoaded(true);
      });

    const unwatchProvider = storage.watch<ProviderName>(
      STORAGE_KEYS.provider,
      (val) => {
        if (val) setProviderState(normalizeProviderName(val));
      },
    );
    const unwatchConfigs = storage.watch<ProviderConfigsMap>(
      STORAGE_KEYS.providerConfigs,
      (val) => {
        if (val) setProviderConfigs(val);
      },
    );
    const unwatchProfiles = storage.watch<UserProfile[]>(
      STORAGE_KEYS.profiles,
      (val) => {
        if (Array.isArray(val) && val.length > 0) setProfiles(val);
      },
    );
    const unwatchActiveProfile = storage.watch<string>(
      STORAGE_KEYS.activeProfileId,
      (val) => {
        if (typeof val === 'string' && val) setActiveProfileId(val);
      },
    );
    const unwatchPrefs = storage.watch<SmartFormPreferences>(
      STORAGE_KEYS.preferences,
      (val) => {
        if (val) {
          const nextPrefs = { ...DEFAULT_PREFERENCES, ...val };
          preferencesRef.current = nextPrefs;
          setPreferencesState(nextPrefs);
        }
      },
    );
    const unwatchMail = storage.watch<GrabMailState>(STORAGE_KEYS.mailState, (val) => {
      if (val) setMailState({ ...DEFAULT_MAIL_STATE, ...val });
    });
    const unwatchOrModels = storage.watch<OpenRouterModelsCache>(
      STORAGE_KEYS.openrouterFreeModels,
      (val) => {
        if (val && Array.isArray(val.models) && val.models.length > 0) {
          setOpenrouterModels(val.models);
        }
      },
    );
    const unwatchLastFill = storage.watch<LastFillSummary>(
      STORAGE_KEYS.lastFillSummary,
      (val) => {
        setLastFillSummary(val ?? null);
      },
    );

    return () => {
      active = false;
      unwatchProvider();
      unwatchConfigs();
      unwatchProfiles();
      unwatchActiveProfile();
      unwatchPrefs();
      unwatchMail();
      unwatchOrModels();
      unwatchLastFill();
    };
  }, [hydrateAll]);

  const activeProfile = useMemo(() => {
    return profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  }, [profiles, activeProfileId]);

  const activeConfig = useMemo(() => {
    return providerConfigs[provider];
  }, [providerConfigs, provider]);

  const setActiveProvider = useCallback(async (next: ProviderName) => {
    setProviderState(next);
    await storage.setItem(STORAGE_KEYS.provider, next);
  }, []);

  const updateProviderConfig = useCallback(
    async (target: ProviderName, patch: Partial<ProviderSettings>) => {
      const safePatch: Partial<ProviderSettings> = { ...patch };
      if (typeof patch.apiKey === 'string') {
        safePatch.apiKey = sanitizePlainText(
          patch.apiKey,
          INPUT_LIMITS.apiKeyMax,
          false,
        );
      }
      if (typeof patch.model === 'string') {
        safePatch.model = sanitizePlainText(
          patch.model,
          INPUT_LIMITS.modelIdMax,
          false,
        );
      }
      if (typeof patch.baseUrl === 'string') {
        safePatch.baseUrl = sanitizePlainText(
          patch.baseUrl,
          INPUT_LIMITS.baseUrlMax,
          false,
        );
      }

      let nextConfigs!: ProviderConfigsMap;
      setProviderConfigs((prev) => {
        nextConfigs = {
          ...prev,
          [target]: {
            ...prev[target],
            ...safePatch,
          },
        };
        return nextConfigs;
      });
      // Read fresh in case of concurrent updates
      const current =
        (await storage.getItem<ProviderConfigsMap>(STORAGE_KEYS.providerConfigs)) ??
        DEFAULT_PROVIDER_CONFIGS;
      const merged: ProviderConfigsMap = {
        ...current,
        [target]: {
          ...current[target],
          ...safePatch,
        },
      };
      setProviderConfigs(merged);
      await storage.setItem(STORAGE_KEYS.providerConfigs, merged);
    },
    [],
  );

  const selectActiveProfile = useCallback(async (profileId: string) => {
    setActiveProfileId(profileId);
    await storage.setItem(STORAGE_KEYS.activeProfileId, profileId);
  }, []);

  const createProfile = useCallback(
    async (input: CreateProfileInput): Promise<UserProfile> => {
      const current =
        (await storage.getItem<UserProfile[]>(STORAGE_KEYS.profiles)) ?? profiles;
      if (current.length >= INPUT_LIMITS.maxProfiles) {
        throw new Error(`Maximum ${INPUT_LIMITS.maxProfiles} profiles allowed.`);
      }

      const nameCheck = validateProfileName(input.name);
      if (!nameCheck.valid) {
        throw new Error(nameCheck.error || 'Invalid profile name.');
      }
      const infoCheck = validateProfileUserInfo(input.userInfo);
      if (!infoCheck.valid) {
        throw new Error(infoCheck.error || 'Invalid profile data.');
      }
      const emailCheck = validateOptionalEmail(input.tempEmail || '');
      if (!emailCheck.valid) {
        throw new Error(emailCheck.error || 'Invalid profile email.');
      }

      const nextProfile: UserProfile = {
        id: createProfileId(),
        name: nameCheck.sanitized,
        mode: 'custom',
        userInfo: infoCheck.sanitized,
        ...(emailCheck.sanitized ? { tempEmail: emailCheck.sanitized } : {}),
        useTempEmail: Boolean(input.useTempEmail),
        accent: input.accent ?? 'blue',
        updatedAt: Date.now(),
      };
      const updated = [...current, nextProfile];
      setProfiles(updated);
      setActiveProfileId(nextProfile.id);
      await Promise.all([
        storage.setItem(STORAGE_KEYS.profiles, updated),
        storage.setItem(STORAGE_KEYS.activeProfileId, nextProfile.id),
      ]);
      return nextProfile;
    },
    [profiles],
  );

  const updateProfile = useCallback(
    async (id: string, patch: Partial<Omit<UserProfile, 'id'>>) => {
      const current =
        (await storage.getItem<UserProfile[]>(STORAGE_KEYS.profiles)) ?? profiles;

      let nextName: string | undefined;
      if (typeof patch.name === 'string') {
        const nameCheck = validateProfileName(patch.name);
        if (!nameCheck.valid) {
          throw new Error(nameCheck.error || 'Invalid profile name.');
        }
        nextName = nameCheck.sanitized;
      }

      let nextUserInfo: string | undefined;
      if (typeof patch.userInfo === 'string') {
        const infoCheck = validateProfileUserInfo(patch.userInfo);
        if (!infoCheck.valid) {
          throw new Error(infoCheck.error || 'Invalid profile data.');
        }
        nextUserInfo = infoCheck.sanitized;
      }

      let nextTempEmail: string | undefined;
      if (typeof patch.tempEmail === 'string') {
        const emailCheck = validateOptionalEmail(patch.tempEmail);
        if (!emailCheck.valid) {
          throw new Error(emailCheck.error || 'Invalid profile email.');
        }
        nextTempEmail = emailCheck.sanitized;
      }

      const updated = current.map((p) => {
        if (p.id !== id) return p;
        const merged: UserProfile = {
          ...p,
          ...patch,
          name: nextName ?? p.name,
          userInfo: nextUserInfo ?? p.userInfo,
          updatedAt: Date.now(),
        };
        if (nextTempEmail !== undefined) {
          if (nextTempEmail) {
            merged.tempEmail = nextTempEmail;
          } else {
            delete merged.tempEmail;
          }
        }
        return merged;
      });
      setProfiles(updated);
      await storage.setItem(STORAGE_KEYS.profiles, updated);
    },
    [profiles],
  );

  const duplicateProfile = useCallback(
    async (id: string): Promise<UserProfile | null> => {
      const current =
        (await storage.getItem<UserProfile[]>(STORAGE_KEYS.profiles)) ?? profiles;
      if (current.length >= INPUT_LIMITS.maxProfiles) return null;
      const source = current.find((p) => p.id === id);
      if (!source) return null;
      const copy: UserProfile = {
        ...source,
        id: createProfileId(),
        mode: 'custom',
        name: sanitizePlainText(
          `${source.name} (Copy)`,
          INPUT_LIMITS.profileNameMax,
          false,
        ),
        updatedAt: Date.now(),
      };
      const updated = [...current, copy];
      setProfiles(updated);
      setActiveProfileId(copy.id);
      await Promise.all([
        storage.setItem(STORAGE_KEYS.profiles, updated),
        storage.setItem(STORAGE_KEYS.activeProfileId, copy.id),
      ]);
      return copy;
    },
    [profiles],
  );

  const deleteProfile = useCallback(
    async (id: string): Promise<boolean> => {
      if (id === RANDOM_PROFILE_ID) {
        return false;
      }
      const current =
        (await storage.getItem<UserProfile[]>(STORAGE_KEYS.profiles)) ?? profiles;
      const target = current.find((p) => p.id === id);
      if (!target || target.mode === 'random') {
        return false;
      }
      const updated = current.filter((p) => p.id !== id);
      if (updated.length === 0) {
        return false;
      }
      const nextActive =
        activeProfileId === id ? updated[0].id : activeProfileId;
      setProfiles(updated);
      setActiveProfileId(nextActive);
      await Promise.all([
        storage.setItem(STORAGE_KEYS.profiles, updated),
        storage.setItem(STORAGE_KEYS.activeProfileId, nextActive),
      ]);
      return true;
    },
    [profiles, activeProfileId],
  );

  const updatePreferences = useCallback(
    async (patch: Partial<SmartFormPreferences>) => {
      const next: SmartFormPreferences = {
        ...DEFAULT_PREFERENCES,
        ...preferencesRef.current,
        ...patch,
      };
      preferencesRef.current = next;
      setPreferencesState(next);
      await storage.setItem(STORAGE_KEYS.preferences, next);
    },
    [],
  );

  const refreshOpenRouterFreeModels = useCallback(async (): Promise<{
    success: boolean;
    models?: OpenRouterModelOption[];
    message?: string;
  }> => {
    return (await browser.runtime.sendMessage({
      action: 'fetch-openrouter-free-models',
    })) as {
      success: boolean;
      models?: OpenRouterModelOption[];
      message?: string;
    };
  }, []);

  const fetchCustomModels = useCallback(
    async (
      baseUrl: string,
      apiKey?: string,
    ): Promise<{
      success: boolean;
      models?: string[];
      latencyMs?: number;
      message?: string;
    }> => {
      return (await browser.runtime.sendMessage({
        action: 'fetch-custom-models',
        baseUrl,
        apiKey,
      })) as {
        success: boolean;
        models?: string[];
        latencyMs?: number;
        message?: string;
      };
    },
    [],
  );

  const testConnection = useCallback(
    async (config: ResolvedAIConfig): Promise<ConnectionTestResult> => {
      return (await browser.runtime.sendMessage({
        action: 'test-provider-connection',
        config,
      })) as ConnectionTestResult;
    },
    [],
  );

  const getRateLimitStatus = useCallback(
    async (tabId?: number): Promise<RateLimitSnapshot & { tabLocked?: boolean }> => {
      return (await browser.runtime.sendMessage({
        action: 'get-rate-limit-status',
        tabId,
      })) as RateLimitSnapshot & { tabLocked?: boolean };
    },
    [],
  );

  return {
    isLoaded,
    provider,
    providerConfigs,
    activeConfig,
    openrouterModels,
    profiles,
    activeProfileId,
    activeProfile,
    preferences,
    mailState,
    lastFillSummary,
    setActiveProvider,
    updateProviderConfig,
    selectActiveProfile,
    createProfile,
    updateProfile,
    duplicateProfile,
    deleteProfile,
    updatePreferences,
    refreshOpenRouterFreeModels,
    fetchCustomModels,
    testConnection,
    getRateLimitStatus,
  };
}

export default useFormData;
