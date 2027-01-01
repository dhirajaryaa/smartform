import { useCallback, useEffect, useMemo, useState } from 'react';
import { storage } from '#imports';

export type ActiveProvider = 'groqai' | 'gemini';

export interface ConfigFormValue {
  apiKey: string;
  provider: ActiveProvider;
  userInfo: string;
}

const DEFAULT_CONFIG: ConfigFormValue = {
  apiKey: '',
  provider: 'groqai',
  userInfo: '',
};

function normalizeProvider(value: unknown): ActiveProvider {
  return value === 'gemini' ? 'gemini' : 'groqai';
}

function useFormData() {
  const [formData, setFormData] = useState<ConfigFormValue>(DEFAULT_CONFIG);
  const [savedData, setSavedData] = useState<ConfigFormValue>(DEFAULT_CONFIG);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadFromStorage() {
      try {
        const [apiKey, userInfo, provider] = await Promise.all([
          storage.getItem<string>('local:apiKey'),
          storage.getItem<string>('local:userInfo'),
          storage.getItem<string>('local:provider'),
        ]);

        if (!active) return;

        const hydrated: ConfigFormValue = {
          apiKey: typeof apiKey === 'string' ? apiKey : '',
          userInfo: typeof userInfo === 'string' ? userInfo : '',
          provider: normalizeProvider(provider),
        };

        setFormData(hydrated);
        setSavedData(hydrated);
      } catch {
        // Fallback safely when opened outside extension storage context
      } finally {
        if (active) setIsLoaded(true);
      }
    }

    loadFromStorage();
    return () => {
      active = false;
    };
  }, []);

  const saveFormData = useCallback(async (nextValue: ConfigFormValue): Promise<ConfigFormValue> => {
    const normalized: ConfigFormValue = {
      provider: normalizeProvider(nextValue.provider),
      apiKey: nextValue.apiKey.trim(),
      userInfo: nextValue.userInfo,
    };

    await Promise.all([
      storage.setItem('local:provider', normalized.provider),
      storage.setItem('local:apiKey', normalized.apiKey),
      storage.setItem('local:userInfo', normalized.userInfo),
    ]);

    setFormData(normalized);
    setSavedData(normalized);
    return normalized;
  }, []);

  const isDirty = useMemo(() => {
    return (
      formData.provider !== savedData.provider ||
      formData.apiKey.trim() !== savedData.apiKey.trim() ||
      formData.userInfo !== savedData.userInfo
    );
  }, [formData, savedData]);

  return {
    formData,
    setFormData,
    savedData,
    isLoaded,
    isDirty,
    saveFormData,
  };
}

export default useFormData;
