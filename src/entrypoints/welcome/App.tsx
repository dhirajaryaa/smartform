import { useCallback, useEffect, useState } from 'react';
import { storage } from '#imports';
import { PikaIcon } from '@pikaicons/react';
import { ExternalLinkSquareIcon } from '@pikaicons/core-free';
import { PROVIDERS } from '@/ai/providers';
import { ProviderConfigsMap, ProviderName } from '@/ai/types';
import Logo from '@/components/Logo';
import {
  getActiveProviderConfig,
  getProfilesState,
  STORAGE_KEYS,
  UserProfile,
} from '@/lib/storage';

const WEBSITE_URL = 'https://smartform.dhirajarya.in/';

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

  const statusDotClass =
    setupStatus.state === 'loading'
      ? 'bg-[var(--sf-ink-muted)]'
      : setupStatus.providerReady
        ? 'bg-[var(--sf-success)]'
        : 'bg-[var(--sf-warn)]';

  return (
    <div className="sf-hero-gradient min-h-screen text-[var(--sf-ink)] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[#f7f8f8] focus:text-[#08090a] focus:text-[13px] focus:font-[590] focus:outline-2 focus:outline-offset-2 focus:outline-white"
      >
        Skip to main content
      </a>

      <div className="flex-1 w-full max-w-[900px] mx-auto px-5 sm:px-8 pt-8 sm:pt-10 pb-16 sm:pb-20 flex flex-col">
        <div
          className={[
            't-stagger flex-1 flex flex-col',
            heroShown ? 'is-shown' : '',
          ].join(' ')}
        >
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <Logo size={24} className="shrink-0" decorative />
              <span className="text-[15px] font-[590] tracking-[-0.015em] text-[var(--sf-ink)] truncate">
                SmartForm
              </span>
            </div>
            <span className="text-[12.5px] font-medium text-[var(--sf-ink-secondary)]">
              v2.0
            </span>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 flex flex-col justify-center max-w-2xl py-10 focus:outline-none"
          >
            <h1 className="t-stagger-line t-stagger-line--1 font-display text-[clamp(2.2rem,5vw,3.6rem)] font-medium leading-[1.04] tracking-[-0.032em] text-[var(--sf-ink)] text-balance">
              Thanks for installing SmartForm.
            </h1>
            <p className="t-stagger-line t-stagger-line--2 mt-4 text-[15.5px] sm:text-[16.5px] leading-[1.6] text-white/95 max-w-[54ch] text-pretty">
              Click the SmartForm icon in your browser toolbar to choose a model and profile, and right-click any form to fill it.
            </p>
            <div
              aria-live="polite"
              className="t-stagger-line t-stagger-line--3 mt-6 inline-flex items-start gap-2.5 self-start max-w-full rounded-lg bg-[#08090a]/75 border border-white/15 px-3.5 py-2.5 text-[13px] leading-[1.45] text-[#d0d6e0]"
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 mt-[5px] ${statusDotClass}`}
              />
              <span className="min-w-0">
                {setupStatus.state === 'loading' ? (
                  'Checking saved extension settings...'
                ) : setupStatus.state === 'error' ? (
                  'Open SmartForm from your browser toolbar to manage provider and profile settings.'
                ) : (
                  <>
                    Current setup:{' '}
                    <span className="font-medium text-[var(--sf-ink)]">
                      {setupStatus.providerLabel}
                    </span>{' '}
                    ({setupStatus.providerReady ? 'ready' : 'setup needed'}), active profile{' '}
                    <span className="font-medium text-[var(--sf-ink)]">
                      {setupStatus.profileName}
                    </span>
                    .
                  </>
                )}
              </span>
            </div>

            <div className="t-stagger-line t-stagger-line--4 mt-7 flex flex-wrap items-center gap-3">
              <a
                href={WEBSITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="t-press inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[40px] px-4.5 rounded-lg bg-gradient-to-b from-[#ffffff] to-[#edf2fa] hover:from-[#ffffff] hover:to-[#f7f8f8] text-[#08090a] text-[13.5px] font-[590] tracking-[-0.01em] border border-white/90 shadow-[0_1px_2px_rgba(8,9,10,0.28),0_10px_28px_rgba(8,9,10,0.28)] hover:shadow-[0_2px_6px_rgba(8,9,10,0.32),0_14px_34px_rgba(8,9,10,0.34)] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white no-underline"
              >
                <PikaIcon
                  icon={ExternalLinkSquareIcon}
                  size={15}
                  strokeWidth={1.9}
                  aria-hidden="true"
                  className="shrink-0"
                />
                <span>Visit smartform.dhirajarya.in</span>
              </a>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

export default WelcomeApp;
