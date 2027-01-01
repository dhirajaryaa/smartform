import { useState } from 'react';
import { PikaIcon } from '@pikaicons/react';
import {
  AlertTriangleIcon,
  BotIcon,
  CheckTickCircleIcon,
  CopyCopiedIcon,
  CopyIcon,
  EnvelopeIcon,
  PencilEditIcon,
  Settings01Icon,
  SparkleAi01Icon,
  UserIcon,
} from '@pikaicons/core-free';
import { PROVIDERS } from '@/ai/providers';
import { ProviderName, ProviderSettings } from '@/ai/types';
import {
  ProfileAccent,
  SmartFormPreferences,
  UserProfile,
} from '@/lib/storage';

export type PopupTabId = 'fill' | 'profiles' | 'mail' | 'settings';

const ACCENT_DOT: Record<ProfileAccent, string> = {
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400',
};

interface FillTabProps {
  activeProfile: UserProfile;
  provider: ProviderName;
  activeConfig: ProviderSettings;
  preferences: SmartFormPreferences;
  effectiveTempEmail: string;
  emailSource: 'temp_mail' | 'profile_email' | 'none';
  onNavigate: (tab: PopupTabId) => void;
  onToggleAutoFillEmail: (enabled: boolean) => Promise<void>;
}

function FillTab({
  activeProfile,
  provider,
  activeConfig,
  preferences,
  effectiveTempEmail,
  emailSource,
  onNavigate,
  onToggleAutoFillEmail,
}: FillTabProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const isRandomProfile = activeProfile.mode === 'random';

  const providerMeta = PROVIDERS[provider];
  const needsApiKey = providerMeta.requiresApiKey && !activeConfig.apiKey.trim();
  const needsCustomSetup =
    provider === 'custom' &&
    (!activeConfig.baseUrl?.trim() || !activeConfig.model.trim());
  const isProviderReady = !needsApiKey && !needsCustomSetup;

  const copyEmail = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Clipboard blocked in restricted preview
    }
  };

  const profileSnippet = activeProfile.userInfo.trim();

  return (
    <div className="flex flex-col gap-3">
      {/* Provider warning if setup incomplete */}
      {!isProviderReady && (
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="t-press sf-focus-ring cursor-pointer w-full text-left rounded-lg px-3.5 py-3 border border-amber-500/35 bg-[var(--sf-warn-bg)] flex items-start gap-3 transition-colors hover:opacity-95"
        >
          <PikaIcon
            icon={AlertTriangleIcon}
            size={16}
            strokeWidth={1.9}
            className="text-[var(--sf-warn)] shrink-0 mt-0.5"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-[590] text-[var(--sf-ink)] leading-snug">
              {needsCustomSetup
                ? 'Finish Custom / Local endpoint setup'
                : `${providerMeta.label} API key needed`}
            </p>
            <p className="text-[12px] leading-relaxed text-[var(--sf-ink-secondary)] mt-1">
              Open Settings to add credentials or pick an OpenRouter :free model.
            </p>
          </div>
          <span className="text-[12px] font-medium text-[var(--sf-accent-text)] shrink-0 self-center">
            Setup
          </span>
        </button>
      )}

      {/* Active Profile Card */}
      <section className="sf-card p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            {isRandomProfile ? (
              <PikaIcon
                icon={SparkleAi01Icon}
                size={12}
                strokeWidth={1.9}
                className="text-emerald-500 shrink-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${ACCENT_DOT[activeProfile.accent]}`}
              />
            )}
            <h2 className="text-[13px] font-[590] tracking-[-0.01em] text-[var(--sf-ink)] truncate">
              {activeProfile.name}
            </h2>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--sf-accent-text)]">
              <PikaIcon icon={CheckTickCircleIcon} size={11} strokeWidth={2} />
              Active
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profiles')}
            className="t-press sf-focus-ring cursor-pointer inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] text-[12px] font-medium text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-3)] transition-colors shrink-0"
          >
            <PikaIcon icon={PencilEditIcon} size={12} strokeWidth={1.85} />
            <span>Profiles</span>
          </button>
        </div>

        {isRandomProfile ? (
          <p className="text-[12.5px] leading-relaxed text-[var(--sf-ink-muted)]">
            Generates fresh realistic sample data on every fill.
          </p>
        ) : profileSnippet ? (
          <p className="text-[12.5px] leading-relaxed text-[var(--sf-ink-muted)] line-clamp-3 whitespace-pre-wrap break-words">
            {profileSnippet}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('profiles')}
            className="t-press sf-focus-ring cursor-pointer w-full text-left rounded-[6px] border border-dashed border-[var(--sf-line-strong)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:border-[var(--sf-ink-muted)] transition-colors flex items-center gap-2.5"
          >
            <PikaIcon icon={UserIcon} size={13} strokeWidth={1.8} className="shrink-0" />
            <span>Add name, email, phone, or role to guide AI fills (optional)</span>
          </button>
        )}
      </section>

      {/* Active Email Quick Strip */}
      <section className="sf-card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <PikaIcon
              icon={EnvelopeIcon}
              size={13}
              strokeWidth={1.85}
              className="text-[var(--sf-ink-secondary)] shrink-0"
            />
            <h2 className="text-[13px] font-[590] tracking-[-0.01em] text-[var(--sf-ink)]">
              {emailSource === 'profile_email' ? 'Profile Email' : 'Temp Mail'}
            </h2>
          </div>

          {isRandomProfile ? (
            <label className="cursor-pointer inline-flex items-center gap-1.5 text-[12px] text-[var(--sf-ink-muted)] select-none">
              <input
                type="checkbox"
                checked={preferences.autoFillTempEmail}
                onChange={(e) => void onToggleAutoFillEmail(e.target.checked)}
                className="w-3.5 h-3.5 rounded cursor-pointer"
              />
              <span>Auto-fill</span>
            </label>
          ) : (
            <span className="text-[11px] font-medium text-[var(--sf-ink-subtle)]">
              {emailSource === 'profile_email'
                ? 'Default profile'
                : activeProfile.useTempEmail
                  ? 'Temp mail'
                  : 'Temp fallback'}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-[6px] bg-[var(--sf-surface-2)] border border-[var(--sf-line)] pl-3 pr-1.5 py-1 min-w-0">
          <span className="font-mono text-[11.5px] text-[var(--sf-ink-secondary)] truncate select-all min-w-0">
            {effectiveTempEmail || 'Generating…'}
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={!effectiveTempEmail}
              onClick={() => void copyEmail(effectiveTempEmail)}
              aria-label="Copy email"
              className="t-press sf-focus-ring cursor-pointer inline-flex items-center gap-1 min-h-[28px] px-2 rounded-[4px] text-[11.5px] font-medium text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-3)] transition-colors disabled:opacity-50"
            >
              <span className="t-icon-swap" data-state={copiedEmail ? 'b' : 'a'}>
                <span className="t-icon" data-icon="a">
                  <PikaIcon icon={CopyIcon} size={11.5} strokeWidth={1.85} />
                </span>
                <span className="t-icon" data-icon="b">
                  <PikaIcon icon={CopyCopiedIcon} size={11.5} strokeWidth={1.85} />
                </span>
              </span>
              <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigate(emailSource === 'profile_email' ? 'profiles' : 'mail')
              }
              className="t-press sf-focus-ring cursor-pointer px-2 py-1 rounded-[4px] text-[11.5px] font-medium text-[var(--sf-accent-text)] hover:bg-[var(--sf-accent-soft)] transition-colors"
            >
              {emailSource === 'profile_email' ? 'Edit' : 'Inbox'}
            </button>
          </div>
        </div>
      </section>

      {/* AI Engine & Last Activity Strip */}
      <section className="sf-card p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[8px] bg-[var(--sf-surface-2)] border border-[var(--sf-line)] flex items-center justify-center shrink-0">
            <PikaIcon
              icon={BotIcon}
              size={15}
              strokeWidth={1.8}
              className="text-[var(--sf-ink-secondary)]"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-medium text-[var(--sf-ink)] truncate">
                {providerMeta.label}
              </span>
              {provider === 'openrouter' && (
                <span className="text-[11px] font-medium text-[var(--sf-success)]">
                  Free
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-[var(--sf-ink-muted)] truncate mt-0.5">
              {activeConfig.model || 'No model selected'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="t-press sf-focus-ring cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-[12px] font-medium text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-3)] transition-colors shrink-0"
        >
          <PikaIcon icon={Settings01Icon} size={12} strokeWidth={1.85} />
          <span>Change</span>
        </button>
      </section>
    </div>
  );
}

export default FillTab;
