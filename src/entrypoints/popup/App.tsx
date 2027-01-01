import { useEffect, useRef, useState } from 'react';
import { PikaIcon } from '@pikaicons/react';
import {
  CheckTickCircleIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  HomeSimpleIcon,
  LaptopIcon,
  MoonIcon,
  Settings01Icon,
  SparkleAi01Icon,
  SunIcon,
  UserIcon,
} from '@pikaicons/core-free';
import FillTab, { PopupTabId } from '@/components/FillTab';
import Links from '@/components/Links';
import Logo from '@/components/Logo';
import MailTab from '@/components/MailTab';
import ProfilesTab from '@/components/ProfilesTab';
import SettingsTab from '@/components/SettingsTab';
import useFormData from '@/hooks/useFormData';
import { useGrabMail } from '@/hooks/useGrabMail';
import { PROVIDERS } from '@/ai/providers';
import {
  ProfileAccent,
  resolveActiveFillEmail,
  ThemeMode,
} from '@/lib/storage';

const ACCENT_DOT: Record<ProfileAccent, string> = {
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400',
};

function App() {
  const {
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
  } = useFormData();

  const [activeTab, setActiveTab] = useState<PopupTabId>('fill');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const grabMail = useGrabMail({
    mailState,
    autoRefresh: activeTab === 'mail',
  });

  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        profileDropdownRef.current &&
        !profileDropdownRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        profileButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (preferences.theme === 'light' || preferences.theme === 'dark') {
      document.documentElement.dataset.theme = preferences.theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, [preferences.theme]);

  const providerMeta = PROVIDERS[provider];
  const needsSetup =
    (providerMeta.requiresApiKey && !activeConfig.apiKey.trim()) ||
    (provider === 'custom' &&
      (!activeConfig.baseUrl?.trim() || !activeConfig.model.trim()));

  const statusMeta = !isLoaded
    ? { dot: 'bg-[var(--sf-ink-muted)]', label: 'Loading' }
    : needsSetup
      ? { dot: 'bg-[var(--sf-warn)]', label: 'Setup needed' }
      : { dot: 'bg-[var(--sf-success)]', label: 'Ready' };

  const navItems: ReadonlyArray<{
    id: PopupTabId;
    label: string;
    icon: typeof HomeSimpleIcon;
  }> = [
    { id: 'fill', label: 'Home', icon: HomeSimpleIcon },
    { id: 'profiles', label: 'Profiles', icon: UserIcon },
    { id: 'mail', label: 'Mail', icon: EnvelopeIcon },
    { id: 'settings', label: 'Settings', icon: Settings01Icon },
  ];

  return (
    <div className="sf-shell">
      {/* Header with Brand + 1-click Profile Switcher + Status */}
      <header className="px-3.5 py-2.5 border-b border-[var(--sf-border)] bg-[var(--sf-surface)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <Logo size={24} decorative />
          <span className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--sf-ink)]">
            SmartForm
          </span>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          {/* Quick Profile Switcher Pill */}
          <div className="relative" ref={profileDropdownRef}>
            <button
              ref={profileButtonRef}
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              aria-expanded={profileMenuOpen}
              aria-haspopup="listbox"
              aria-controls={profileMenuOpen ? 'profile-menu' : undefined}
              title="Switch active profile"
              className="sf-focus-ring cursor-pointer inline-flex items-center gap-1.5 max-w-[138px] px-2 py-1 rounded-full bg-[var(--sf-surface-subtle)] hover:bg-[var(--sf-surface-hover)] border border-[var(--sf-border)] text-[12px] font-medium text-[var(--sf-ink)] transition-colors"
            >
              {activeProfile.mode === 'random' ? (
                <PikaIcon
                  icon={SparkleAi01Icon}
                  size={12}
                  strokeWidth={2}
                  className="text-emerald-500 shrink-0"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${ACCENT_DOT[activeProfile.accent]}`}
                />
              )}
              <span className="truncate">{activeProfile.name}</span>
              <PikaIcon
                icon={ChevronDownIcon}
                size={12}
                strokeWidth={2}
                className="text-[var(--sf-ink-muted)] shrink-0"
              />
            </button>

            {profileMenuOpen && (
              <div
                id="profile-menu"
                role="listbox"
                aria-label="Select active profile"
                className="absolute right-0 mt-1.5 w-48 rounded-lg bg-[var(--sf-surface)] border border-[var(--sf-border-strong)] shadow-lg py-1 z-50"
              >
                {profiles.map((prof) => {
                  const selected = prof.id === activeProfileId;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        void selectActiveProfile(prof.id);
                        setProfileMenuOpen(false);
                        profileButtonRef.current?.focus();
                      }}
                      className="cursor-pointer w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[12.5px] hover:bg-[var(--sf-surface-subtle)] text-[var(--sf-ink)] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {prof.mode === 'random' ? (
                          <PikaIcon
                            icon={SparkleAi01Icon}
                            size={12}
                            strokeWidth={2}
                            className="text-emerald-500 shrink-0"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full shrink-0 ${ACCENT_DOT[prof.accent]}`}
                          />
                        )}
                        <span className="truncate">{prof.name}</span>
                      </span>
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
                <div className="mt-1 pt-1 border-t border-[var(--sf-border)] px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setActiveTab('profiles');
                      profileButtonRef.current?.focus();
                    }}
                    className="cursor-pointer w-full px-2 py-1 rounded text-left text-[11.5px] font-medium text-[var(--sf-accent-text)] hover:bg-[var(--sf-accent-soft)] transition-colors"
                  >
                    Manage profiles…
                  </button>
                </div>
              </div>
            )}
          </div>

          <div
            className="flex items-center gap-1.5 text-[11.5px] text-[var(--sf-ink-secondary)] whitespace-nowrap shrink-0"
            title={statusMeta.label}
          >
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
            <span>{statusMeta.label}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              const order: ThemeMode[] = ['system', 'light', 'dark'];
              const next =
                order[(order.indexOf(preferences.theme) + 1) % order.length];
              void updatePreferences({ theme: next });
            }}
            title={`Theme: ${preferences.theme} (click to switch)`}
            aria-label={`Theme: ${preferences.theme}. Switch theme`}
            className="sf-focus-ring cursor-pointer w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors shrink-0"
          >
            <PikaIcon
              icon={
                preferences.theme === 'light'
                  ? SunIcon
                  : preferences.theme === 'dark'
                    ? MoonIcon
                    : LaptopIcon
              }
              size={14}
              strokeWidth={1.85}
            />
          </button>
        </div>
      </header>

      {/* 4-Tab Nav */}
      <div className="px-3.5 py-2 border-b border-[var(--sf-border)] bg-[var(--sf-bg)]">
        <nav
          aria-label="SmartForm sections"
          className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)]"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={[
                  'sf-focus-ring cursor-pointer relative rounded-md py-1.5 px-2 text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors select-none',
                  active
                    ? 'bg-[var(--sf-surface)] text-[var(--sf-accent-text)] border border-[var(--sf-border-strong)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                    : 'text-[var(--sf-ink-secondary)] border border-transparent hover:text-[var(--sf-ink)]',
                ].join(' ')}
              >
                <PikaIcon icon={item.icon} size={13} strokeWidth={1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Scrollable Tab Viewport */}
      <main
        className={[
          'flex-1 min-h-0 px-3.5 py-3',
          activeTab === 'mail' ? 'flex flex-col overflow-hidden' : 'sf-scroll',
        ].join(' ')}
      >
        {activeTab === 'fill' && (() => {
          const resolvedEmail = resolveActiveFillEmail(
            activeProfile,
            grabMail.effectiveAddress,
            preferences.autoFillTempEmail,
          );
          return (
            <FillTab
              activeProfile={activeProfile}
              provider={provider}
              activeConfig={activeConfig}
              preferences={preferences}
              effectiveTempEmail={
                resolvedEmail.email || grabMail.effectiveAddress
              }
              emailSource={resolvedEmail.source}
              onNavigate={setActiveTab}
              onToggleAutoFillEmail={(enabled) =>
                updatePreferences({ autoFillTempEmail: enabled })
              }
            />
          );
        })()}

        {activeTab === 'profiles' && (
          <ProfilesTab
            profiles={profiles}
            activeProfileId={activeProfileId}
            currentGrabMail={grabMail.effectiveAddress}
            onSelectProfile={selectActiveProfile}
            onCreateProfile={createProfile}
            onUpdateProfile={updateProfile}
            onDuplicateProfile={duplicateProfile}
            onDeleteProfile={deleteProfile}
          />
        )}

        {activeTab === 'mail' && (
          <MailTab
            mailState={mailState}
            preferences={preferences}
            isBusy={grabMail.isBusy}
            isRefreshing={grabMail.isRefreshing}
            actionNotice={grabMail.actionNotice}
            effectiveAddress={grabMail.effectiveAddress}
            selectedMessage={grabMail.selectedMessage}
            onClearSelectedMessage={() => grabMail.setSelectedMessage(null)}
            onGenerateAddress={grabMail.generateAddress}
            onUpdatePreferences={updatePreferences}
            onPollNow={() => grabMail.pollNow(false)}
            onOpenMessage={grabMail.openMessage}
            onDeleteMessage={grabMail.deleteMessage}
            onClearInbox={grabMail.clearInbox}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            provider={provider}
            providerConfigs={providerConfigs}
            openrouterModels={openrouterModels}
            preferences={preferences}
            grabMailAddress={grabMail.effectiveAddress}
            onSelectProvider={setActiveProvider}
            onUpdateProviderConfig={updateProviderConfig}
            onRefreshOpenRouterFreeModels={refreshOpenRouterFreeModels}
            onFetchCustomModels={fetchCustomModels}
            onTestConnection={testConnection}
            onUpdatePreferences={updatePreferences}
            onSetCustomGrabMailName={grabMail.setCustomLocalPart}
            onGenerateGrabMailAddress={grabMail.generateAddress}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="px-3.5 py-2 border-t border-[var(--sf-border)] bg-[var(--sf-surface)] flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-[var(--sf-ink-muted)] whitespace-nowrap">
          SmartForm 2.0
        </span>
        <Links />
      </footer>
    </div>
  );
}

export default App;
