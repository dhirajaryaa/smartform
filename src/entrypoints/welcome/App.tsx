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
import {
  getActiveProviderConfig,
  getProfilesState,
  STORAGE_KEYS,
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

const GUARANTEES = [
  {
    icon: ShieldCheckIcon,
    title: 'Local storage only',
    body: 'Profiles, keys, and settings stay in browser.storage.local with zero tracking.',
  },
  {
    icon: BotIcon,
    title: 'Free and local BYOK',
    body: 'Built-in OpenRouter :free picker plus Ollama and LM Studio support.',
  },
  {
    icon: CheckTickCircleIcon,
    title: 'Never auto-submits',
    body: 'Review every filled value in the page before submitting.',
  },
] as const;

interface SetupStatus {
  state: 'loading' | 'ready' | 'error';
  providerLabel: string;
  providerReady: boolean;
  profileName: string;
}

function WelcomeApp() {
  const [heroShown, setHeroShown] = useState(false);
  const [setupStatus, setSetupStatus] = useState<SetupStatus>({
    state: 'loading',
    providerLabel: 'OpenRouter Free',
    providerReady: false,
    profileName: 'Random Data',
  });

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setHeroShown(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const refreshSetupStatus = useCallback(async () => {
    try {
      const [activeProvider, profilesState] = await Promise.all([
        getActiveProviderConfig(),
        getProfilesState(),
      ]);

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
      unwatchProvider();
      unwatchConfigs();
      unwatchProfiles();
      unwatchActiveProfile();
    };
  }, [refreshSetupStatus]);

  return (
    <div className="min-h-screen bg-[var(--sf-canvas)] text-[var(--sf-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[var(--sf-accent)] focus:text-white focus:text-[13px] focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Hero band with the landing page dark-to-cobalt gradient */}
      <section className="sf-hero-gradient border-b border-[var(--sf-line)] w-full">
        <div className="max-w-[900px] mx-auto px-5 sm:px-8 pt-8 sm:pt-10 pb-12 sm:pb-16">
          <div
            className={[
              't-stagger',
              heroShown ? 'is-shown' : '',
            ].join(' ')}
          >
            <header className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 min-w-0">
                <Logo size={22} className="shrink-0" decorative />
                <span className="text-[14px] font-[590] tracking-[-0.015em] text-[var(--sf-ink)] truncate">
                  SmartForm
                </span>
              </div>
              <span className="text-[12px] text-[var(--sf-ink-muted)]">
                v2.0
              </span>
            </header>

            <div className="mt-12 sm:mt-16 max-w-2xl">
              <h1 className="t-stagger-line t-stagger-line--1 font-display text-[clamp(2.1rem,4.6vw,3.35rem)] font-medium leading-[1.04] tracking-[-0.032em] text-[var(--sf-ink)] text-balance">
                Thanks for installing SmartForm.
              </h1>
              <p className="t-stagger-line t-stagger-line--2 mt-4 text-[15.5px] leading-[1.6] text-blue-50/85 max-w-[56ch] text-pretty">
                Click the SmartForm icon in your browser toolbar to choose a model and profile, or follow the quick setup below.
              </p>
              <p
                aria-live="polite"
                className="t-stagger-line t-stagger-line--3 mt-4 text-[12.5px] text-blue-50/70"
              >
                {setupStatus.state === 'loading'
                  ? 'Checking saved extension settings...'
                  : setupStatus.state === 'error'
                    ? 'Open SmartForm from your browser toolbar to manage provider and profile settings.'
                    : `Current setup: ${setupStatus.providerLabel} (${setupStatus.providerReady ? 'ready' : 'setup needed'}), active profile ${setupStatus.profileName}.`}
              </p>
            </div>
          </div>
        </div>
      </section>

      <main
        id="main-content"
        tabIndex={-1}
        className="max-w-[900px] mx-auto px-5 sm:px-8 focus:outline-none"
      >
        {/* Quickstart in 4 Steps */}
        <section className="py-12 sm:py-16 border-b border-[var(--sf-line)]">
          <div className="max-w-2xl">
            <h2 className="font-display text-[clamp(1.5rem,3vw,2rem)] font-medium leading-[1.1] tracking-[-0.024em] text-[var(--sf-ink)] text-balance">
              Get started in four steps
            </h2>
            <p className="mt-3 text-[14.5px] leading-[1.6] text-[var(--sf-ink-muted)] text-pretty">
              Choose a provider, save a profile, then right-click any form to fill it with SmartForm.
            </p>
          </div>

          <ol className="mt-9 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-8 list-none p-0 m-0">
            {SETUP_STEPS.map((item) => (
              <li
                key={item.step}
                className="pt-5 border-t border-[var(--sf-line)] flex flex-col gap-2"
              >
                <span className="text-[12px] font-medium text-[var(--sf-ink-subtle)]">
                  Step {item.step}
                </span>
                <h3 className="inline-flex items-center gap-2 text-[15px] font-[590] tracking-[-0.01em] text-[var(--sf-ink)]">
                  <PikaIcon
                    icon={item.icon}
                    size={14}
                    strokeWidth={1.85}
                    className="text-[var(--sf-accent-text)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item.title}</span>
                </h3>
                <p className="text-[14px] leading-[1.6] text-[var(--sf-ink-muted)] text-pretty">
                  {item.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Privacy & Control */}
        <section
          aria-labelledby="guarantees-heading"
          className="py-12 sm:py-16 border-b border-[var(--sf-line)]"
        >
          <div className="max-w-2xl">
            <h2
              id="guarantees-heading"
              className="font-display text-[clamp(1.5rem,3vw,2rem)] font-medium leading-[1.1] tracking-[-0.024em] text-[var(--sf-ink)] text-balance"
            >
              Built so you stay in control
            </h2>
            <p className="mt-3 text-[14.5px] leading-[1.6] text-[var(--sf-ink-muted)] text-pretty">
              No servers, no ads, and no analytics. Here is what you can expect on every site.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 sm:grid-cols-3 gap-8">
            {GUARANTEES.map((item) => (
              <div
                key={item.title}
                className="pt-5 border-t border-[var(--sf-line)] flex flex-col gap-2"
              >
                <PikaIcon
                  icon={item.icon}
                  size={16}
                  strokeWidth={1.85}
                  className="text-[var(--sf-accent-text)] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-[14.5px] font-[590] tracking-[-0.01em] text-[var(--sf-ink)]">
                  {item.title}
                </h3>
                <p className="text-[13.5px] leading-[1.6] text-[var(--sf-ink-muted)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Local LLM Note */}
        <section className="py-12 sm:py-16">
          <div className="rounded-[8px] bg-[var(--sf-surface)] border border-[var(--sf-line)] p-5 sm:p-6 flex items-start gap-3.5">
            <PikaIcon
              icon={ServerIcon}
              size={17}
              strokeWidth={1.85}
              className="text-[var(--sf-ink-secondary)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-[14.5px] font-[590] tracking-[-0.01em] text-[var(--sf-ink)]">
                Using local Ollama or LM Studio?
              </h2>
              <p className="mt-2 text-[14px] leading-[1.6] text-[var(--sf-ink-muted)]">
                Select <strong className="text-[var(--sf-ink-secondary)] font-medium">Custom / Local</strong> in Settings, click the Ollama preset (
                <code className="font-mono text-[12px] px-1.5 py-0.5 rounded-[4px] bg-[var(--sf-surface-3)] border border-[var(--sf-line)] text-[var(--sf-ink)]">
                  http://localhost:11434/v1
                </code>
                ), leave API key empty, and set{' '}
                <code className="font-mono text-[12px] px-1.5 py-0.5 rounded-[4px] bg-[var(--sf-surface-3)] border border-[var(--sf-line)] text-[var(--sf-ink)]">
                  OLLAMA_ORIGINS=*
                </code>{' '}
                if browser requests are blocked by CORS.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--sf-line)] bg-[var(--sf-canvas)]">
        <div className="max-w-[900px] mx-auto px-5 sm:px-8 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="sf-welcome-footer-row flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-[var(--sf-ink-subtle)]">
            <span className="inline-flex items-center gap-2 text-[var(--sf-ink-secondary)] font-medium">
              <Logo size={18} decorative />
              <span>SmartForm</span>
            </span>
            <span>Free and open source</span>
          </div>
          <Links />
        </div>
      </footer>
    </div>
  );
}

export default WelcomeApp;
