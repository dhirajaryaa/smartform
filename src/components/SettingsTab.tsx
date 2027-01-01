import { FormEvent, useEffect, useRef, useState } from 'react';
import { browser } from '#imports';
import { PikaIcon } from '@pikaicons/react';
import {
  AlertCircleIcon,
  CheckTickCircleIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  ExternalLinkSquareIcon,
  EyeOffIcon,
  EyeOnIcon,
  KeyLeftIcon,
  LaptopIcon,
  MoonIcon,
  QuestionMarkCircleIcon,
  RefreshIcon,
  ServerIcon,
  SunIcon,
} from '@pikaicons/core-free';
import { DEFAULT_MODELS, PROVIDERS } from '@/ai/providers';
import {
  ConnectionTestResult,
  OpenRouterModelOption,
  ProviderConfigsMap,
  ProviderName,
  ProviderSettings,
  ResolvedAIConfig,
} from '@/ai/types';
import {
  DEFAULT_GRABMAIL_DOMAIN,
  SmartFormPreferences,
  ThemeMode,
} from '@/lib/storage';
import {
  containsUnsafeMarkup,
  INPUT_LIMITS,
  validateApiKey,
  validateBaseUrl,
  validateGrabMailLocalPart,
  validateModelId,
} from '@/utils/validation';

const PROVIDER_CARDS: ReadonlyArray<{
  id: ProviderName;
  title: string;
  subtitle: string;
  badge?: string;
}> = [
  {
    id: 'openrouter',
    title: 'OpenRouter Free',
    subtitle: ':free catalog',
    badge: 'Free',
  },
  { id: 'custom', title: 'Custom / Local', subtitle: 'Ollama, LM Studio, BYOK' },
];

interface SettingsTabProps {
  provider: ProviderName;
  providerConfigs: ProviderConfigsMap;
  openrouterModels: OpenRouterModelOption[];
  preferences: SmartFormPreferences;
  grabMailAddress: string;
  onSelectProvider: (provider: ProviderName) => Promise<void>;
  onUpdateProviderConfig: (
    provider: ProviderName,
    patch: Partial<ProviderSettings>,
  ) => Promise<void>;
  onRefreshOpenRouterFreeModels: () => Promise<{
    success: boolean;
    models?: OpenRouterModelOption[];
    message?: string;
  }>;
  onFetchCustomModels: (
    baseUrl: string,
    apiKey?: string,
  ) => Promise<{
    success: boolean;
    models?: string[];
    latencyMs?: number;
    message?: string;
  }>;
  onTestConnection: (config: ResolvedAIConfig) => Promise<ConnectionTestResult>;
  onUpdatePreferences: (patch: Partial<SmartFormPreferences>) => Promise<void>;
  onSetCustomGrabMailName: (localPart: string) => Promise<string | null>;
  onGenerateGrabMailAddress: () => Promise<string>;
}

function SettingsTab({
  provider,
  providerConfigs,
  openrouterModels,
  preferences,
  grabMailAddress,
  onSelectProvider,
  onUpdateProviderConfig,
  onRefreshOpenRouterFreeModels,
  onFetchCustomModels,
  onTestConnection,
  onUpdatePreferences,
  onSetCustomGrabMailName,
  onGenerateGrabMailAddress,
}: SettingsTabProps) {
  const [showKey, setShowKey] = useState(false);
  const [customOrModelMode, setCustomOrModelMode] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [modelsNotice, setModelsNotice] = useState<string | null>(null);
  const [fetchedCustomModels, setFetchedCustomModels] = useState<string[]>([]);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const currentLocalPart = grabMailAddress.split('@')[0] || '';
  const [nameDraft, setNameDraft] = useState(currentLocalPart);
  const [mailSaveNotice, setMailSaveNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const currentConfig = providerConfigs[provider];
  const providerMeta = PROVIDERS[provider];

  useEffect(() => {
    setNameDraft(currentLocalPart);
  }, [currentLocalPart]);

  useEffect(() => {
    setTestResult(null);
    setModelsNotice(null);
    setShowKey(false);
    setModelMenuOpen(false);
  }, [provider]);

  useEffect(() => {
    if (!modelMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        modelMenuRef.current &&
        !modelMenuRef.current.contains(e.target as Node)
      ) {
        setModelMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModelMenuOpen(false);
        modelTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    const rafId = window.requestAnimationFrame(() => {
      modelMenuRef.current
        ?.querySelector('[role="listbox"]')
        ?.scrollIntoView({ block: 'nearest' });
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    if (provider === 'openrouter') {
      const inList = openrouterModels.some((m) => m.id === currentConfig.model);
      setCustomOrModelMode(!inList && Boolean(currentConfig.model));
    }
  }, [provider, openrouterModels, currentConfig.model]);

  const baseUrlCheck =
    provider === 'custom'
      ? validateBaseUrl(currentConfig.baseUrl || '')
      : { valid: true, sanitized: '' };
  const apiKeyCheck = validateApiKey(
    currentConfig.apiKey,
    provider,
    false,
  );
  const modelCheck = validateModelId(currentConfig.model, false);

  const handleRefreshOpenRouter = async () => {
    setIsRefreshingModels(true);
    setModelsNotice(null);
    try {
      const res = await onRefreshOpenRouterFreeModels();
      if (res.success && res.models) {
        setModelsNotice(`Loaded ${res.models.length} free models from OpenRouter.`);
      } else {
        setModelsNotice(res.message || 'Could not refresh OpenRouter free models.');
      }
    } finally {
      setIsRefreshingModels(false);
    }
  };

  const handleFetchCustomModels = async () => {
    if (!baseUrlCheck.valid) {
      setModelsNotice(baseUrlCheck.error || 'Enter a valid Base URL first.');
      return;
    }
    if (!apiKeyCheck.valid) {
      setModelsNotice(apiKeyCheck.error || 'Fix API key validation error first.');
      return;
    }
    setIsRefreshingModels(true);
    setModelsNotice(null);
    try {
      const res = await onFetchCustomModels(
        currentConfig.baseUrl || '',
        currentConfig.apiKey,
      );
      if (res.success && res.models) {
        setFetchedCustomModels(res.models);
        if (res.models.length > 0 && !currentConfig.model.trim()) {
          await onUpdateProviderConfig('custom', { model: res.models[0] });
        }
        setModelsNotice(
          res.models.length > 0
            ? `Found ${res.models.length} models (${res.latencyMs ?? 0}ms).`
            : 'Endpoint responded, but returned no models.',
        );
      } else {
        setModelsNotice(res.message || 'Failed to fetch models.');
      }
    } finally {
      setIsRefreshingModels(false);
    }
  };

  const handleTest = async () => {
    const keyForTest = validateApiKey(
      currentConfig.apiKey,
      provider,
      providerMeta.requiresApiKey,
    );
    const modelForTest = validateModelId(
      currentConfig.model,
      provider === 'custom',
    );
    if (!baseUrlCheck.valid) {
      setTestResult({
        success: false,
        message: baseUrlCheck.error || 'Invalid Base URL.',
      });
      return;
    }
    if (!keyForTest.valid) {
      setTestResult({
        success: false,
        message: keyForTest.error || 'Invalid API key.',
      });
      return;
    }
    if (!modelForTest.valid) {
      setTestResult({
        success: false,
        message: modelForTest.error || 'Invalid model ID.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await onTestConnection({
        provider,
        apiKey: keyForTest.sanitized,
        model: modelForTest.sanitized || DEFAULT_MODELS.openrouter,
        baseUrl: baseUrlCheck.sanitized || currentConfig.baseUrl,
      });
      setTestResult(result);
      if (result.models && result.models.length > 0) {
        setFetchedCustomModels(result.models);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const openWelcomeGuide = () => {
    try {
      const url = browser.runtime.getURL('/welcome.html');
      void browser.tabs.create({ url });
    } catch {
      // Ignore outside extension context
    }
  };

  const cleanDraftCheck = validateGrabMailLocalPart(nameDraft);
  const canSaveCustomName =
    nameDraft.trim().length > 0 && cleanDraftCheck.sanitized !== currentLocalPart;

  const handleSaveGrabMailName = async (e: FormEvent) => {
    e.preventDefault();
    if (!cleanDraftCheck.valid) {
      setMailSaveNotice({
        ok: false,
        text: cleanDraftCheck.error || 'Invalid temp mail name.',
      });
      return;
    }
    const saved = await onSetCustomGrabMailName(cleanDraftCheck.sanitized);
    if (saved) {
      setNameDraft(cleanDraftCheck.sanitized);
      setMailSaveNotice({ ok: true, text: `Active: ${saved}` });
    }
  };

  const handleResetRandomName = async () => {
    const generated = await onGenerateGrabMailAddress();
    const local = generated.split('@')[0] || '';
    setNameDraft(local);
    setMailSaveNotice({ ok: true, text: `Active: ${generated}` });
  };

  const isNonFreeOpenRouterWarning =
    provider === 'openrouter' &&
    currentConfig.model.trim() !== '' &&
    currentConfig.model.trim() !== 'openrouter/free' &&
    !currentConfig.model.trim().endsWith(':free');

  return (
    <div className="flex flex-col gap-3">
      {/* Provider Switcher */}
      <fieldset className="m-0 border-0 p-0">
        <legend className="block text-[12.5px] font-semibold text-[var(--sf-ink)] mb-1.5">
          AI Provider
        </legend>
        <div
          role="radiogroup"
          aria-label="AI provider"
          className="grid grid-cols-2 gap-1.5"
        >
          {PROVIDER_CARDS.map((card) => {
            const selected = provider === card.id;
            return (
              <label
                key={card.id}
                className={[
                  'cursor-pointer rounded-lg px-2.5 py-2 border transition-colors select-none',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--sf-ring)]',
                  selected
                    ? 'bg-[var(--sf-accent-soft)] border-[var(--sf-accent)] text-[var(--sf-ink)]'
                    : 'bg-[var(--sf-surface)] border-[var(--sf-border)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-border-strong)] hover:text-[var(--sf-ink)]',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name="provider"
                  value={card.id}
                  checked={selected}
                  onChange={() => void onSelectProvider(card.id)}
                  className="sr-only"
                />
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[12.5px] font-semibold leading-tight">
                    {card.title}
                  </span>
                  {card.badge && (
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--sf-success-bg)] text-[var(--sf-success)]">
                      {card.badge}
                    </span>
                  )}
                </div>
                <span className="block text-[11px] text-[var(--sf-ink-muted)] leading-tight mt-0.5 truncate">
                  {card.subtitle}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Active Provider Settings Card */}
      <section className="sf-card p-3 flex flex-col gap-2.5">
        {provider === 'custom' && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="custom-base-url"
                className="text-[12.5px] font-medium text-[var(--sf-ink)] inline-flex items-center gap-1"
              >
                <PikaIcon icon={ServerIcon} size={13} strokeWidth={1.85} />
                <span>Base URL</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateProviderConfig('custom', {
                      baseUrl: 'http://localhost:11434/v1',
                    })
                  }
                  className="sf-focus-ring cursor-pointer px-1.5 py-0.5 rounded text-[11px] font-medium bg-[var(--sf-surface-subtle)] hover:bg-[var(--sf-surface-hover)] text-[var(--sf-ink-secondary)]"
                >
                  Ollama
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateProviderConfig('custom', {
                      baseUrl: 'http://localhost:1234/v1',
                    })
                  }
                  className="sf-focus-ring cursor-pointer px-1.5 py-0.5 rounded text-[11px] font-medium bg-[var(--sf-surface-subtle)] hover:bg-[var(--sf-surface-hover)] text-[var(--sf-ink-secondary)]"
                >
                  LM Studio
                </button>
              </div>
            </div>
            <div className="sf-input-well rounded-lg">
              <input
                id="custom-base-url"
                type="url"
                maxLength={INPUT_LIMITS.baseUrlMax}
                value={currentConfig.baseUrl || ''}
                onChange={(e) =>
                  void onUpdateProviderConfig('custom', { baseUrl: e.target.value })
                }
                placeholder="http://localhost:11434/v1"
                spellCheck={false}
                className="w-full bg-transparent px-3 py-1.5 font-mono text-[12.5px] text-[var(--sf-ink)] focus:outline-none"
              />
            </div>
            {(currentConfig.baseUrl || '').trim().length > 0 && !baseUrlCheck.valid && (
              <p className="mt-1 text-[11px] text-[var(--sf-danger)]">
                {baseUrlCheck.error}
              </p>
            )}
          </div>
        )}

        {/* API Key field */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="provider-api-key"
              className="text-[12.5px] font-medium text-[var(--sf-ink)] inline-flex items-center gap-1"
            >
              <PikaIcon icon={KeyLeftIcon} size={13} strokeWidth={1.85} />
              <span>
                {providerMeta.label} API key
                {!providerMeta.requiresApiKey && (
                  <span className="text-[var(--sf-ink-muted)] font-normal"> (optional)</span>
                )}
              </span>
            </label>
          </div>
          <div className="sf-input-well rounded-lg flex items-center pr-1">
            <input
              id="provider-api-key"
              type={showKey ? 'text' : 'password'}
              maxLength={INPUT_LIMITS.apiKeyMax}
              value={currentConfig.apiKey}
              onChange={(e) =>
                void onUpdateProviderConfig(provider, {
                  apiKey: e.target.value,
                })
              }
              placeholder={
                providerMeta.requiresApiKey
                  ? `Enter your ${providerMeta.label} API key`
                  : 'Leave blank for local Ollama / LM Studio'
              }
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 bg-transparent px-3 py-1.5 font-mono text-[12.5px] text-[var(--sf-ink)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="sf-focus-ring cursor-pointer w-8 h-8 rounded-md inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] transition-colors shrink-0"
            >
              <PikaIcon
                icon={showKey ? EyeOffIcon : EyeOnIcon}
                size={15}
                strokeWidth={1.85}
              />
            </button>
          </div>
          {!apiKeyCheck.valid ? (
            <p className="mt-1 text-[11px] text-[var(--sf-danger)]">
              {apiKeyCheck.error}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-[var(--sf-ink-muted)]">
              {provider === 'openrouter'
                ? 'Stored locally in your browser. Free tier uses :free models.'
                : 'Only sent to your configured OpenAI-compatible endpoint.'}
            </p>
          )}
        </div>

        {/* Model Selector per provider */}
        {provider === 'openrouter' ? (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="openrouter-model"
                className="text-[12.5px] font-medium text-[var(--sf-ink)]"
              >
                Free model selection
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomOrModelMode((prev) => !prev)}
                  className="sf-focus-ring cursor-pointer text-[11px] font-medium text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)]"
                >
                  {customOrModelMode ? 'Pick from list' : 'Custom ID'}
                </button>
                <button
                  type="button"
                  disabled={isRefreshingModels}
                  onClick={() => void handleRefreshOpenRouter()}
                  className="sf-focus-ring cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sf-accent-text)] hover:underline disabled:opacity-50"
                >
                  <PikaIcon
                    icon={RefreshIcon}
                    size={11}
                    strokeWidth={2}
                    className={isRefreshingModels ? 'animate-spin' : ''}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {customOrModelMode ? (
              <div className="sf-input-well rounded-lg">
                <input
                  id="openrouter-model"
                  type="text"
                  maxLength={INPUT_LIMITS.modelIdMax}
                  value={currentConfig.model}
                  onChange={(e) =>
                    void onUpdateProviderConfig('openrouter', {
                      model: e.target.value,
                    })
                  }
                  placeholder="openrouter/free or provider/model:free"
                  spellCheck={false}
                  className="w-full bg-transparent px-3 py-1.5 font-mono text-[12px] text-[var(--sf-ink)] focus:outline-none"
                />
              </div>
            ) : (
              <div className="relative" ref={modelMenuRef}>
                {(() => {
                  const selectedId =
                    currentConfig.model || DEFAULT_MODELS.openrouter;
                  const selectedOption = openrouterModels.find(
                    (m) => m.id === selectedId,
                  );
                  return (
                    <button
                      ref={modelTriggerRef}
                      id="openrouter-model"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={modelMenuOpen}
                      aria-controls={
                        modelMenuOpen ? 'openrouter-model-menu' : undefined
                      }
                      onClick={() => setModelMenuOpen((prev) => !prev)}
                      className="sf-focus-ring cursor-pointer w-full sf-input-well rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-left min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[12px] font-medium text-[var(--sf-ink)] truncate leading-tight">
                          {selectedOption?.name || selectedId}
                        </span>
                        <span className="block font-mono text-[11px] text-[var(--sf-ink-muted)] truncate leading-tight mt-0.5">
                          {selectedId}
                        </span>
                      </div>
                      <PikaIcon
                        icon={ChevronDownIcon}
                        size={14}
                        strokeWidth={1.9}
                        className={[
                          'text-[var(--sf-ink-muted)] shrink-0 transition-transform',
                          modelMenuOpen ? 'rotate-180' : '',
                        ].join(' ')}
                      />
                    </button>
                  );
                })()}

                {modelMenuOpen && (
                  <div
                    id="openrouter-model-menu"
                    role="listbox"
                    aria-label="OpenRouter free models"
                    className="absolute left-0 right-0 mt-1 w-full max-w-full rounded-lg bg-[var(--sf-surface)] border border-[var(--sf-border-strong)] shadow-lg z-40 overflow-hidden"
                  >
                    <div className="max-h-[196px] overflow-y-auto overflow-x-hidden sf-scroll py-1">
                      {openrouterModels.map((m) => {
                        const selected =
                          m.id ===
                          (currentConfig.model || DEFAULT_MODELS.openrouter);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setModelMenuOpen(false);
                              void onUpdateProviderConfig('openrouter', {
                                model: m.id,
                              });
                              modelTriggerRef.current?.focus();
                            }}
                            className={[
                              'cursor-pointer w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left min-w-0 transition-colors',
                              selected
                                ? 'bg-[var(--sf-accent-soft)] text-[var(--sf-ink)]'
                                : 'text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)]',
                            ].join(' ')}
                          >
                            <div className="min-w-0 flex-1">
                              <span className="block text-[12px] font-medium truncate leading-tight">
                                {m.name}
                              </span>
                              <span className="block font-mono text-[11px] text-[var(--sf-ink-muted)] truncate leading-tight mt-0.5">
                                {m.id}
                              </span>
                            </div>
                            {selected && (
                              <PikaIcon
                                icon={CheckTickCircleIcon}
                                size={13}
                                strokeWidth={2}
                                className="text-[var(--sf-accent-text)] shrink-0"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!modelCheck.valid ? (
              <p className="mt-1 text-[11px] text-[var(--sf-danger)]">
                {modelCheck.error}
              </p>
            ) : isNonFreeOpenRouterWarning ? (
              <p className="mt-1 text-[11px] text-[var(--sf-warn)]">
                Note: This model ID does not end with :free. Use openrouter/free or a :free ID to avoid paid usage.
              </p>
            ) : null}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="custom-model"
                className="text-[12.5px] font-medium text-[var(--sf-ink)]"
              >
                Model ID
              </label>
              <button
                type="button"
                disabled={isRefreshingModels}
                onClick={() => void handleFetchCustomModels()}
                className="sf-focus-ring cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sf-accent-text)] hover:underline disabled:opacity-50"
              >
                <PikaIcon
                  icon={RefreshIcon}
                  size={11}
                  strokeWidth={2}
                  className={isRefreshingModels ? 'animate-spin' : ''}
                />
                <span>Fetch /models</span>
              </button>
            </div>
            <div className="sf-input-well rounded-lg">
              <input
                id="custom-model"
                type="text"
                maxLength={INPUT_LIMITS.modelIdMax}
                value={currentConfig.model}
                onChange={(e) =>
                  void onUpdateProviderConfig('custom', { model: e.target.value })
                }
                placeholder="e.g. llama3.2, qwen2.5:7b, gpt-4o-mini"
                spellCheck={false}
                className="w-full bg-transparent px-3 py-1.5 font-mono text-[12.5px] text-[var(--sf-ink)] focus:outline-none"
              />
            </div>
            {currentConfig.model.trim().length > 0 && !modelCheck.valid && (
              <p className="mt-1 text-[11px] text-[var(--sf-danger)]">
                {modelCheck.error}
              </p>
            )}
            {fetchedCustomModels.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {fetchedCustomModels.slice(0, 8).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      void onUpdateProviderConfig('custom', { model: id })
                    }
                    className={[
                      'sf-focus-ring cursor-pointer px-2 py-0.5 rounded font-mono text-[11px] border transition-colors',
                      currentConfig.model === id
                        ? 'border-[var(--sf-accent)] bg-[var(--sf-accent-soft)] text-[var(--sf-accent-text)]'
                        : 'border-[var(--sf-border)] bg-[var(--sf-surface-subtle)] text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)]',
                    ].join(' ')}
                  >
                    {id}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {modelsNotice && (
          <p className="text-[11.5px] text-[var(--sf-ink-secondary)]">{modelsNotice}</p>
        )}

        {/* Test Connection button + feedback */}
        <div className="pt-0.5 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={isTesting}
            onClick={() => void handleTest()}
            className="sf-focus-ring cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sf-border-strong)] bg-[var(--sf-surface)] hover:bg-[var(--sf-surface-subtle)] text-[12px] font-medium text-[var(--sf-ink)] transition-colors disabled:opacity-60"
          >
            <PikaIcon
              icon={RefreshIcon}
              size={13}
              strokeWidth={1.9}
              className={isTesting ? 'animate-spin' : ''}
            />
            <span>{isTesting ? 'Testing…' : 'Test connection'}</span>
          </button>
        </div>

        {testResult && (
          <div
            role="status"
            className={[
              'rounded-lg px-2.5 py-2 text-[12px] flex items-start gap-2',
              testResult.success
                ? 'bg-[var(--sf-success-bg)] text-[var(--sf-success)]'
                : 'bg-[var(--sf-danger-bg)] text-[var(--sf-danger)]',
            ].join(' ')}
          >
            <PikaIcon
              icon={testResult.success ? CheckTickCircleIcon : AlertCircleIcon}
              size={14}
              strokeWidth={2}
              className="shrink-0 mt-0.5"
            />
            <span className="leading-snug break-words">{testResult.message}</span>
          </div>
        )}
      </section>

      {/* Custom Temp Mail Username (fixed @grabmail.io domain) */}
      <section className="sf-card p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="settings-grabmail-name"
            className="text-[12.5px] font-medium text-[var(--sf-ink)] inline-flex items-center gap-1.5"
          >
            <PikaIcon icon={EnvelopeIcon} size={13} strokeWidth={1.85} />
            <span>Temp mail name</span>
          </label>
          <button
            type="button"
            onClick={() => void handleResetRandomName()}
            className="sf-focus-ring cursor-pointer text-[11px] font-medium text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] transition-colors"
          >
            Random
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSaveGrabMailName(e)}
          className="flex items-center gap-1.5"
        >
          <div className="sf-input-well rounded-lg flex items-center flex-1 min-w-0 overflow-hidden">
            <input
              id="settings-grabmail-name"
              type="text"
              maxLength={INPUT_LIMITS.grabMailLocalMax}
              value={nameDraft}
              onChange={(e) => {
                const raw = e.target.value;
                if (containsUnsafeMarkup(raw) || /[<>]/.test(raw)) {
                  setMailSaveNotice({
                    ok: false,
                    text: 'Script and HTML characters are not allowed.',
                  });
                } else {
                  setMailSaveNotice(null);
                }
                const beforeAt = raw.includes('@') ? raw.split('@')[0] : raw;
                setNameDraft(
                  beforeAt
                    .toLowerCase()
                    .replace(/[^a-z0-9._-]/g, '')
                    .slice(0, INPUT_LIMITS.grabMailLocalMax),
                );
              }}
              placeholder="custom.name"
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              className="w-full min-w-0 bg-transparent pl-2.5 pr-1.5 py-1.5 font-mono text-[12px] text-[var(--sf-ink)] focus:outline-none"
            />
            <span
              title="Fixed temp mail domain"
              className="shrink-0 px-2 py-1.5 font-mono text-[12px] text-[var(--sf-ink-muted)] bg-[var(--sf-surface-subtle)] border-l border-[var(--sf-border)] select-none"
            >
              @{DEFAULT_GRABMAIL_DOMAIN}
            </span>
          </div>

          <button
            type="submit"
            disabled={!canSaveCustomName}
            className="sf-focus-ring cursor-pointer shrink-0 px-2.5 py-1.5 rounded-lg bg-[var(--sf-accent)] hover:bg-[var(--sf-accent-hover)] text-[var(--sf-accent-ink)] text-[12px] font-medium transition-colors disabled:opacity-45"
          >
            Save
          </button>
        </form>

        {mailSaveNotice && (
          <p
            role="status"
            className={`text-[11px] ${
              mailSaveNotice.ok
                ? 'text-[var(--sf-success)]'
                : 'text-[var(--sf-danger)]'
            }`}
          >
            {mailSaveNotice.text}
          </p>
        )}
      </section>

      {/* Appearance Theme Selector */}
      <section className="sf-card p-3 flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[var(--sf-ink)]">
          Appearance
        </span>
        <div
          role="radiogroup"
          aria-label="Theme mode"
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)]"
        >
          {(
            [
              { id: 'system', label: 'System', icon: LaptopIcon },
              { id: 'light', label: 'Light', icon: SunIcon },
              { id: 'dark', label: 'Dark', icon: MoonIcon },
            ] as const
          ).map((opt) => {
            const active = preferences.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  void onUpdatePreferences({ theme: opt.id as ThemeMode })
                }
                className={[
                  'sf-focus-ring cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium transition-colors',
                  active
                    ? 'bg-[var(--sf-surface)] text-[var(--sf-accent-text)] border border-[var(--sf-border-strong)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                    : 'text-[var(--sf-ink-secondary)] border border-transparent hover:text-[var(--sf-ink)]',
                ].join(' ')}
              >
                <PikaIcon icon={opt.icon} size={12} strokeWidth={1.9} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Help / Setup Guide Link */}
      <button
        type="button"
        onClick={openWelcomeGuide}
        className="sf-focus-ring cursor-pointer sf-card px-3 py-2 flex items-center justify-between text-[12.5px] font-medium text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)] hover:border-[var(--sf-border-strong)] transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <PikaIcon icon={QuestionMarkCircleIcon} size={15} strokeWidth={1.85} />
          <span>Open Setup &amp; Quickstart Guide</span>
        </span>
        <PikaIcon icon={ExternalLinkSquareIcon} size={14} strokeWidth={1.85} />
      </button>
    </div>
  );
}

export default SettingsTab;
