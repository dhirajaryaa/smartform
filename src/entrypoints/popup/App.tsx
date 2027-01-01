import { useEffect, useRef, useState } from 'react';
import { PikaIcon } from '@pikaicons/react';
import {
  CheckTickCircleIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  HomeSimpleIcon,
  Settings01Icon,
  SparkleAi01Icon,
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

  useEffect(() => {
    const blockContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, [contenteditable="true"]')
      ) {
        return;
      }
      event.preventDefault();
    };
    document.addEventListener('contextmenu', blockContextMenu);
    return () => document.removeEventListener('contextmenu', blockContextMenu);
  }, []);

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

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = navItems.findIndex((item) => item.id === activeTab);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % navItems.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + navItems.length) % navItems.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = navItems.length - 1;
    }

    if (nextIndex === null) return;

    event.preventDefault();
    const nextItem = navItems[nextIndex];
    setActiveTab(nextItem.id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="sf-shell">
      {/* Header with Brand + 1-click Profile Switcher + Status */}
      <header className="px-3.5 h-11 border-b border-[var(--sf-line)] bg-[var(--sf-surface-2)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <Logo size={18} decorative />
          <span className="text-[12.5px] font-[590] tracking-[-0.01em] text-[var(--sf-ink)]">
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
              aria-controls="profile-menu"
              title="Switch active profile"
              className="t-press sf-focus-ring cursor-pointer inline-flex items-center gap-1.5 max-w-[136px] min-h-[28px] px-2 rounded-[5px] bg-[var(--sf-surface-3)] hover:bg-[var(--sf-surface-hover)] border border-[var(--sf-line-strong)] text-[11.5px] font-medium text-[var(--sf-ink)]"
            >
              {activeProfile.mode === 'random' ? (
                <PikaIcon
                  icon={SparkleAi01Icon}
                  size={11}
                  strokeWidth={2}
                  className="text-emerald-500 shrink-0"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${ACCENT_DOT[activeProfile.accent]}`}
                />
              )}
              <span className="truncate">{activeProfile.name}</span>
              <PikaIcon
                icon={ChevronDownIcon}
                size={11}
                strokeWidth={2}
                className="text-[var(--sf-ink-muted)] shrink-0"
              />
            </button>

            <div
              id="profile-menu"
              role="listbox"
              data-origin="top-right"
              aria-label="Select active profile"
              aria-hidden={!profileMenuOpen}
              className={[
                't-dropdown sf-menu absolute right-0 mt-1.5 w-52 p-1 z-50',
                profileMenuOpen ? 'is-open' : '',
              ].join(' ')}
            >
              {profiles.map((prof) => {
                const selected = prof.id === activeProfileId;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={profileMenuOpen ? 0 : -1}
                    onClick={() => {
                      void selectActiveProfile(prof.id);
                      setProfileMenuOpen(false);
                      profileButtonRef.current?.focus();
                    }}
                    className="cursor-pointer w-full px-2.5 py-2 rounded-[5px] flex items-center justify-between gap-2 text-left text-[12px] hover:bg-[var(--sf-surface-hover)] text-[var(--sf-ink)] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {prof.mode === 'random' ? (
                        <PikaIcon
                          icon={SparkleAi01Icon}
                          size={11}
                          strokeWidth={2}
                          className="text-emerald-500 shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${ACCENT_DOT[prof.accent]}`}
                        />
                      )}
                      <span className="truncate">{prof.name}</span>
                    </span>
                    {selected && (
                      <PikaIcon
                        icon={CheckTickCircleIcon}
                        size={12}
                        strokeWidth={2}
                        className="text-[var(--sf-accent-text)] shrink-0"
                      />
                    )}
                  </button>
                );
              })}
              <div className="mt-1 pt-1 border-t border-[var(--sf-line)]">
                <button
                  type="button"
                  tabIndex={profileMenuOpen ? 0 : -1}
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setActiveTab('profiles');
                    profileButtonRef.current?.focus();
                  }}
                  className="cursor-pointer w-full px-2.5 py-2 rounded-[5px] text-left text-[12px] font-medium text-[var(--sf-accent-text)] hover:bg-[var(--sf-accent-soft)] transition-colors"
                >
                  Manage profiles…
                </button>
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 text-[11px] text-[var(--sf-ink-muted)] whitespace-nowrap shrink-0"
            title={statusMeta.label}
          >
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
            <span>{statusMeta.label}</span>
          </div>
        </div>
      </header>

      {/* 4-Tab Nav */}
      <div className="px-4 border-b border-[var(--sf-line)] shrink-0">
        <nav
          aria-label="SmartForm sections"
          role="tablist"
          onKeyDown={handleTabKeyDown}
          className="flex items-center gap-1.5 -mb-px overflow-x-auto"
        >
          {navItems.map((item, index) => {
            const active = activeTab === item.id;

            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                id={`tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="main-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => setActiveTab(item.id)}
                className={[
                  'sf-focus-ring cursor-pointer min-h-[38px] px-2.5 border-b-2 text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap select-none',
                  active
                    ? 'border-[var(--sf-accent)] text-[var(--sf-ink)]'
                    : 'border-transparent text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink-secondary)]',
                ].join(' ')}
              >
                <PikaIcon icon={item.icon} size={12} strokeWidth={1.85} className="shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Scrollable Tab Viewport */}
      <main
        id="main-panel"
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className={[
          'flex-1 min-h-0 px-4 py-4',
          activeTab === 'mail' ? 'flex flex-col overflow-hidden' : 'sf-scroll',
        ].join(' ')}
      >
        <div
          key={activeTab}
          className={[
            't-panel-fade',
            activeTab === 'mail' ? 'flex-1 min-h-0 flex flex-col' : '',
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
              grabMailAddress={grabMail.effectiveAddress}
              onSelectProvider={setActiveProvider}
              onUpdateProviderConfig={updateProviderConfig}
              onRefreshOpenRouterFreeModels={refreshOpenRouterFreeModels}
              onFetchCustomModels={fetchCustomModels}
              onTestConnection={testConnection}
              onSetCustomGrabMailName={grabMail.setCustomLocalPart}
              onGenerateGrabMailAddress={grabMail.generateAddress}
            />
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="px-4 py-2.5 border-t border-[var(--sf-line)] bg-[var(--sf-surface-2)] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11.5px] text-[var(--sf-ink-muted)] whitespace-nowrap">
          SmartForm 2.0
        </span>
        <Links />
      </footer>
    </div>
  );
}

export default App;
