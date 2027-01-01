import { useCallback, useEffect, useState } from 'react';
import { storage } from '#imports';
import { PikaIcon } from '@pikaicons/react';
import {
  BotIcon,
  CheckTickCircleIcon,
  EnvelopeIcon,
  KeyLeftIcon,
  ServerIcon,
  ShieldCheckIcon,
  SparkleAi01Icon,
  UserCircleIcon,
} from '@pikaicons/core-free';
import { PROVIDERS } from '@/ai/providers';
import { ProviderConfigsMap, ProviderName } from '@/ai/types';
import Links from '@/components/Links';
import Logo from '@/components/Logo';
import ThemeSwitcher from '@/components/ThemeSwitcher';
import {
  DEFAULT_PREFERENCES,
  getActiveProviderConfig,
  getPreferences,
  getProfilesState,
  SmartFormPreferences,
  STORAGE_KEYS,
  ThemeMode,
  UserProfile,
} from '@/lib/storage';

const SETUP_STEPS = [
  {
    step: '1',
    icon: KeyLeftIcon,
    title: 'Choose your AI provider',
    body: 'Open Settings in the SmartForm popup and pick OpenRouter Free (:free models including openrouter/free), or switch to Custom / Local for Ollama or LM Studio.',
  },
  {
    step: '2',
    icon: UserCircleIcon,
    title: 'Set up your profiles',
    body: 'Create separate profiles for work, signups, or QA testing, or keep Random Data active. Only the active profile is sent when filling.',
  },
  {
    step: '3',
    icon: EnvelopeIcon,
    title: 'Optional temp mail inbox',
    body: 'Copy your @grabmail.io address from the Mail tab, enable Auto-fill email if needed, and read verification emails directly inside the popup.',
  },
  {
    step: '4',
    icon: SparkleAi01Icon,
    title: 'Fill any form on the page',
    body: 'Right-click any form field and select Fill with SmartForm. Passwords, hidden inputs, file uploads, and card fields are never touched.',
  },
] as const;

interface SetupStatus {
  state: 'loading' | 'ready' | 'error';
  providerLabel: string;
  providerReady: boolean;
  profileName: string;
}

function WelcomeApp() {
  const [theme, setTheme] = useState<ThemeMode>('system');
  const [setupStatus, setSetupStatus] = useState<SetupStatus>({
    state: 'loading',
    providerLabel: 'OpenRouter Free',
    providerReady: false,
    profileName: 'Random Data',
  });

  const refreshSetupStatus = useCallback(async () => {
    try {
      const [prefs, activeProvider, profilesState] = await Promise.all([
        getPreferences(),
        getActiveProviderConfig(),
        getProfilesState(),
      ]);

      setTheme(prefs.theme);

      const { provider, config } = activeProvider;
      const meta = PROVIDERS[provider];
      const needsKey = meta.requiresApiKey && !config.apiKey.trim();
      const needsCustom =
        provider === 'custom' &&
        (!config.baseUrl?.trim() || !config.model.trim());

      setSetupStatus({
        state: 'ready',
        providerLabel: meta.label,
        providerReady: !needsKey && !needsCustom,
        profileName: profilesState.activeProfile.name || 'Random Data',
      });
    } catch {
      setSetupStatus({
        state: 'error',
        providerLabel: 'OpenRouter Free',
        providerReady: false,
        profileName: 'Random Data',
      });
    }
  }, []);

  useEffect(() => {
    void refreshSetupStatus();

    const unwatchPrefs = storage.watch<SmartFormPreferences>(
      STORAGE_KEYS.preferences,
      (val) => {
        if (val?.theme) setTheme(val.theme);
      },
    );
    const unwatchProvider = storage.watch<ProviderName>(
      STORAGE_KEYS.provider,
      () => void refreshSetupStatus(),
    );
    const unwatchConfigs = storage.watch<ProviderConfigsMap>(
      STORAGE_KEYS.providerConfigs,
      () => void refreshSetupStatus(),
    );
    const unwatchProfiles = storage.watch<UserProfile[]>(
      STORAGE_KEYS.profiles,
      () => void refreshSetupStatus(),
    );
    const unwatchActiveProfile = storage.watch<string>(
      STORAGE_KEYS.activeProfileId,
      () => void refreshSetupStatus(),
    );

    return () => {
      unwatchPrefs();
      unwatchProvider();
      unwatchConfigs();
      unwatchProfiles();
      unwatchActiveProfile();
    };
  }, [refreshSetupStatus]);

  useEffect(() => {
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, [theme]);

  const handleSetTheme = async (next: ThemeMode) => {
    setTheme(next);
    try {
      const current = await getPreferences().catch(() => DEFAULT_PREFERENCES);
      await storage.setItem(STORAGE_KEYS.preferences, {
        ...current,
        theme: next,
      });
    } catch {
      // Ignore outside extension storage context
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sf-bg)] text-[var(--sf-ink)] px-5 sm:px-8 py-10 sm:py-16">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[var(--sf-accent)] focus:text-[var(--sf-accent-ink)] focus:text-[13px] focus:font-medium"
      >
        Skip to main content
      </a>

      <div className="max-w-[740px] mx-auto flex flex-col gap-10">
        {/* Minimal Welcome Header */}
        <header className="flex flex-col gap-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Logo size={36} className="shrink-0" decorative />
              <span className="text-[15px] font-medium tracking-[-0.02em] text-[var(--sf-ink)] truncate">
                SmartForm
              </span>
              <span className="text-[13px] text-[var(--sf-ink-muted)] hidden sm:inline">
                2.0
              </span>
            </div>

            <ThemeSwitcher
              value={theme}
              onChange={(next) => void handleSetTheme(next)}
            />
          </div>

          <div>
            <h1 className="text-[clamp(1.85rem,4vw,2.5rem)] font-medium leading-[1.1] tracking-[-0.028em] text-[var(--sf-ink)]">
              Thanks for installing SmartForm.
            </h1>
            <p className="mt-3 text-[15.5px] leading-[1.6] text-[var(--sf-ink-secondary)] max-w-[56ch]">
              Click the SmartForm icon in your browser toolbar to choose a model and profile, or follow the quick setup below.
            </p>
            <p
              aria-live="polite"
              className="mt-4 text-[13px] text-[var(--sf-ink-muted)]"
            >
              {setupStatus.state === 'loading'
                ? 'Checking saved extension settings...'
                : setupStatus.state === 'error'
                  ? 'Open SmartForm from your browser toolbar to manage provider and profile settings.'
                  : `Current setup: ${setupStatus.providerLabel} (${setupStatus.providerReady ? 'ready' : 'setup needed'}), active profile ${setupStatus.profileName}.`}
            </p>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex flex-col gap-10 focus:outline-none">
          {/* Quickstart in 4 Steps (single clean surface, no nested card boxes) */}
          <section className="sf-card p-6 sm:p-8 flex flex-col gap-7">
            <h2 className="text-[18px] font-medium leading-[1.25] tracking-[-0.02em] text-[var(--sf-ink)]">
              Quickstart in 4 steps
            </h2>

            <ol className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-8">
              {SETUP_STEPS.map((item) => (
                <li key={item.step} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[12.5px] font-medium tabular-nums text-[var(--sf-ink-muted)] shrink-0">
                      {item.step}.
                    </span>
                    <PikaIcon
                      icon={item.icon}
                      size={16}
                      strokeWidth={1.85}
                      className="text-[var(--sf-accent-text)] shrink-0"
                      aria-hidden="true"
                    />
                    <h3 className="text-[14.5px] font-medium tracking-[-0.01em] text-[var(--sf-ink)]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-[13.5px] leading-[1.6] text-[var(--sf-ink-secondary)]">
                    {item.body}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {/* Quiet 3-Point Privacy & Control Strip (open typography, no extra boxes) */}
          <section aria-labelledby="guarantees-heading" className="pt-2">
            <h2 id="guarantees-heading" className="sr-only">
              Privacy and safety guarantees
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8">
              <div className="flex flex-col gap-2">
                <PikaIcon
                  icon={ShieldCheckIcon}
                  size={18}
                  strokeWidth={1.85}
                  className="text-[var(--sf-accent-text)] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-[var(--sf-ink)]">
                  Local storage only
                </h3>
                <p className="text-[13px] leading-[1.6] text-[var(--sf-ink-secondary)]">
                  Profiles, keys, and settings stay in browser.storage.local with zero tracking.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <PikaIcon
                  icon={BotIcon}
                  size={18}
                  strokeWidth={1.85}
                  className="text-[var(--sf-accent-text)] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-[var(--sf-ink)]">
                  Free and local BYOK
                </h3>
                <p className="text-[13px] leading-[1.6] text-[var(--sf-ink-secondary)]">
                  Built-in OpenRouter :free picker plus Ollama and LM Studio support.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <PikaIcon
                  icon={CheckTickCircleIcon}
                  size={18}
                  strokeWidth={1.85}
                  className="text-[var(--sf-accent-text)] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-[var(--sf-ink)]">
                  Never auto-submits
                </h3>
                <p className="text-[13px] leading-[1.6] text-[var(--sf-ink-secondary)]">
                  Review every filled value in the page before submitting.
                </p>
              </div>
            </div>
          </section>

          {/* Local LLM Note */}
          <section className="rounded-xl bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] p-5 sm:p-6 flex items-start gap-3.5">
            <PikaIcon
              icon={ServerIcon}
              size={18}
              strokeWidth={1.85}
              className="text-[var(--sf-ink-secondary)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-[14px] font-medium tracking-[-0.01em] text-[var(--sf-ink)]">
                Using local Ollama or LM Studio?
              </h2>
              <p className="mt-1.5 text-[13px] leading-[1.6] text-[var(--sf-ink-secondary)]">
                Select <strong>Custom / Local</strong> in Settings, click the Ollama preset (
                <code className="font-mono text-[12px] text-[var(--sf-ink)]">
                  http://localhost:11434/v1
                </code>
                ), leave API key empty, and set{' '}
                <code className="font-mono text-[12px] text-[var(--sf-ink)]">
                  OLLAMA_ORIGINS=*
                </code>{' '}
                if browser requests are blocked by CORS.
              </p>
            </div>
          </section>
        </main>

        <footer className="pt-6 border-t border-[var(--sf-border)]">
          <div className="sf-welcome-footer-row flex items-center justify-between gap-4 text-[13px] text-[var(--sf-ink-muted)]">
            <span>
              Click the SmartForm extension icon in your toolbar to open the popup.
            </span>
            <Links />
          </div>
        </footer>
      </div>
    </div>
  );
}

export default WelcomeApp;
