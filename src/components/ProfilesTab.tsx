import { useState } from 'react';
import { PikaIcon } from '@pikaicons/react';
import {
  CheckTickCircleIcon,
  ChevronLeftIcon,
  CopyIcon,
  DeleteDustbin01Icon,
  EnvelopeIcon,
  PencilEditIcon,
  PlusIcon,
  SparkleAi01Icon,
} from '@pikaicons/core-free';
import { CreateProfileInput } from '@/hooks/useFormData';
import {
  extractEmailFromText,
  ProfileAccent,
  RANDOM_PROFILE_ID,
  UserProfile,
} from '@/lib/storage';
import {
  containsUnsafeMarkup,
  INPUT_LIMITS,
  validateOptionalEmail,
  validateProfileName,
  validateProfileUserInfo,
} from '@/utils/validation';

const ACCENT_OPTIONS: ReadonlyArray<{
  id: ProfileAccent;
  label: string;
  dotClass: string;
}> = [
  { id: 'blue', label: 'Cobalt', dotClass: 'bg-blue-500' },
  { id: 'emerald', label: 'Emerald', dotClass: 'bg-emerald-500' },
  { id: 'amber', label: 'Amber', dotClass: 'bg-amber-500' },
  { id: 'rose', label: 'Rose', dotClass: 'bg-rose-500' },
  { id: 'slate', label: 'Slate', dotClass: 'bg-slate-400' },
];

interface ProfilesTabProps {
  profiles: UserProfile[];
  activeProfileId: string;
  currentGrabMail: string;
  onSelectProfile: (id: string) => Promise<void>;
  onCreateProfile: (input: CreateProfileInput) => Promise<UserProfile>;
  onUpdateProfile: (
    id: string,
    patch: Partial<Omit<UserProfile, 'id'>>,
  ) => Promise<void>;
  onDuplicateProfile: (id: string) => Promise<UserProfile | null>;
  onDeleteProfile: (id: string) => Promise<boolean>;
}

interface EditorState {
  mode: 'create' | 'edit';
  profileId?: string;
  name: string;
  userInfo: string;
  tempEmail: string;
  useTempEmail: boolean;
  accent: ProfileAccent;
}

function ProfilesTab({
  profiles,
  activeProfileId,
  currentGrabMail,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDuplicateProfile,
  onDeleteProfile,
}: ProfilesTabProps) {
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const customCount = profiles.filter((p) => p.mode !== 'random').length;

  const openCreate = () => {
    if (profiles.length >= INPUT_LIMITS.maxProfiles) {
      setError(`Maximum ${INPUT_LIMITS.maxProfiles} profiles allowed.`);
      return;
    }
    setError(null);
    setEditor({
      mode: 'create',
      name: `Profile ${customCount + 1}`,
      userInfo: '',
      tempEmail: '',
      useTempEmail: false,
      accent: ACCENT_OPTIONS[customCount % ACCENT_OPTIONS.length].id,
    });
  };

  const openEdit = (profile: UserProfile) => {
    if (profile.mode === 'random' || profile.id === RANDOM_PROFILE_ID) return;
    setError(null);
    setEditor({
      mode: 'edit',
      profileId: profile.id,
      name: profile.name,
      userInfo: profile.userInfo,
      tempEmail: profile.tempEmail || '',
      useTempEmail: Boolean(profile.useTempEmail),
      accent: profile.accent,
    });
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;

    const nameCheck = validateProfileName(editor.name);
    if (!nameCheck.valid) {
      setError(nameCheck.error || 'Profile name is invalid.');
      return;
    }

    const infoCheck = validateProfileUserInfo(editor.userInfo);
    if (!infoCheck.valid) {
      setError(infoCheck.error || 'Profile data contains blocked characters.');
      return;
    }

    const emailCheck = editor.useTempEmail
      ? { valid: true, sanitized: editor.tempEmail.trim() }
      : validateOptionalEmail(editor.tempEmail);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Enter a valid email address.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      if (editor.mode === 'create') {
        await onCreateProfile({
          name: nameCheck.sanitized,
          userInfo: infoCheck.sanitized,
          tempEmail: emailCheck.sanitized || undefined,
          useTempEmail: editor.useTempEmail,
          accent: editor.accent,
        });
      } else if (editor.profileId) {
        await onUpdateProfile(editor.profileId, {
          name: nameCheck.sanitized,
          userInfo: infoCheck.sanitized,
          tempEmail: emailCheck.sanitized,
          useTempEmail: editor.useTempEmail,
          accent: editor.accent,
        });
      }
      setEditor(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save profile.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicate = async (profileId: string) => {
    setError(null);
    const created = await onDuplicateProfile(profileId);
    if (!created) {
      setError(`Maximum ${INPUT_LIMITS.maxProfiles} profiles allowed.`);
    }
  };

  const handleDelete = async (profileId: string) => {
    setError(null);
    const deleted = await onDeleteProfile(profileId);
    if (!deleted) {
      setError('Built-in Random Data profile cannot be deleted.');
      return;
    }
    if (editor?.profileId === profileId) {
      setEditor(null);
    }
  };

  if (editor) {
    return (
      <form className="flex flex-col gap-4" onSubmit={handleSaveEditor} noValidate>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setEditor(null)}
            className="sf-focus-ring cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 -ml-1 rounded-lg text-[12.5px] font-medium text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors"
          >
            <PikaIcon icon={ChevronLeftIcon} size={15} strokeWidth={1.9} />
            <span>All profiles</span>
          </button>
          <span className="text-[13px] font-medium tracking-[-0.01em] text-[var(--sf-ink)]">
            {editor.mode === 'create' ? 'New profile' : 'Edit profile'}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="profile-name"
              className="text-[13px] font-medium text-[var(--sf-ink)]"
            >
              Profile name
            </label>
            <span className="text-[11.5px] text-[var(--sf-ink-muted)] tabular-nums">
              {editor.name.length}/{INPUT_LIMITS.profileNameMax}
            </span>
          </div>
          <div className="sf-input-well rounded-lg">
            <input
              id="profile-name"
              type="text"
              maxLength={INPUT_LIMITS.profileNameMax}
              value={editor.name}
              onChange={(e) => {
                const val = e.target.value;
                setError(
                  containsUnsafeMarkup(val)
                    ? 'HTML tags and script code are not allowed.'
                    : null,
                );
                setEditor((prev) => (prev ? { ...prev, name: val } : null));
              }}
              placeholder="e.g. Work, QA Testing, Personal"
              className="w-full bg-transparent px-3.5 py-2.5 text-[13px] text-[var(--sf-ink)] focus:outline-none"
              autoFocus
            />
          </div>
        </div>

        <div>
          <span className="block text-[13px] font-medium text-[var(--sf-ink)] mb-2">
            Color tag
          </span>
          <div className="flex items-center gap-2.5">
            {ACCENT_OPTIONS.map((opt) => {
              const selected = editor.accent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setEditor((prev) => (prev ? { ...prev, accent: opt.id } : null))
                  }
                  aria-label={opt.label}
                  aria-pressed={selected}
                  className={[
                    'sf-focus-ring cursor-pointer w-8 h-8 rounded-full flex items-center justify-center transition-transform',
                    selected
                      ? 'ring-2 ring-[var(--sf-ring)] ring-offset-2 ring-offset-[var(--sf-bg)] scale-105'
                      : 'opacity-75 hover:opacity-100',
                  ].join(' ')}
                >
                  <span className={`w-5 h-5 rounded-full ${opt.dotClass}`} />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="profile-userinfo"
              className="text-[13px] font-medium text-[var(--sf-ink)]"
            >
              Full profile data
            </label>
            <div className="flex items-center gap-2">
              <span
                className={[
                  'text-[11.5px] tabular-nums',
                  editor.userInfo.length >= INPUT_LIMITS.profileUserInfoMax
                    ? 'text-[var(--sf-danger)] font-medium'
                    : editor.userInfo.length >=
                        Math.floor(INPUT_LIMITS.profileUserInfoMax * 0.9)
                      ? 'text-[var(--sf-warn)]'
                      : 'text-[var(--sf-ink-muted)]',
                ].join(' ')}
              >
                {editor.userInfo.length}/{INPUT_LIMITS.profileUserInfoMax}
              </span>
              {editor.userInfo.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setEditor((prev) => (prev ? { ...prev, userInfo: '' } : null));
                  }}
                  className="sf-focus-ring cursor-pointer text-[12px] text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] px-2 py-1 rounded-md"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="sf-input-well rounded-lg">
            <textarea
              id="profile-userinfo"
              rows={4}
              maxLength={INPUT_LIMITS.profileUserInfoMax}
              value={editor.userInfo}
              onChange={(e) => {
                const val = e.target.value;
                setError(
                  containsUnsafeMarkup(val)
                    ? 'HTML tags, <script>, and executable URLs are not allowed.'
                    : null,
                );
                setEditor((prev) =>
                  prev
                    ? {
                        ...prev,
                        userInfo: val.slice(0, INPUT_LIMITS.profileUserInfoMax),
                      }
                    : null,
                );
              }}
              placeholder="Full name, email, phone, address, city, postal code, company, role, bio..."
              className="block w-full bg-transparent px-3.5 py-3 text-[13px] leading-[1.55] text-[var(--sf-ink)] focus:outline-none resize-y min-h-[96px] max-h-[170px]"
            />
          </div>
        </div>

        <div className="sf-card p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="profile-default-email"
              className="text-[13px] font-medium text-[var(--sf-ink)]"
            >
              Email
            </label>
            <label className="cursor-pointer inline-flex items-center gap-2 text-[12px] font-medium text-[var(--sf-ink-secondary)] select-none">
              <input
                type="checkbox"
                checked={editor.useTempEmail}
                onChange={(e) =>
                  setEditor((prev) =>
                    prev ? { ...prev, useTempEmail: e.target.checked } : null,
                  )
                }
                className="w-3.5 h-3.5 accent-[var(--sf-accent)] rounded cursor-pointer"
              />
              <span>Use temp mail</span>
            </label>
          </div>

          {editor.useTempEmail ? (
            <div className="rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] px-3 py-2 font-mono text-[12px] text-[var(--sf-ink-secondary)] truncate">
              {currentGrabMail || 'Temp mail'}
            </div>
          ) : (
            <div className="sf-input-well rounded-lg">
              <input
                id="profile-default-email"
                type="email"
                maxLength={INPUT_LIMITS.profileEmailMax}
                value={editor.tempEmail}
                onChange={(e) => {
                  const val = e.target.value;
                  setError(
                    containsUnsafeMarkup(val)
                      ? 'Script or HTML characters are not allowed in email.'
                      : null,
                  );
                  setEditor((prev) =>
                    prev ? { ...prev, tempEmail: val } : null,
                  );
                }}
                placeholder="Default email (blank falls back to temp mail)"
                className="w-full bg-transparent px-3.5 py-2.5 font-mono text-[12px] text-[var(--sf-ink)] focus:outline-none"
              />
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-[12.5px] text-[var(--sf-danger)]">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="sf-focus-ring cursor-pointer flex-1 min-h-10 px-4 py-2.5 rounded-lg bg-[var(--sf-accent)] hover:bg-[var(--sf-accent-hover)] text-[var(--sf-accent-ink)] text-[13px] font-medium transition-colors disabled:opacity-60"
          >
            {isSaving
              ? 'Saving…'
              : editor.mode === 'create'
                ? 'Create profile'
                : 'Save changes'}
          </button>

          {editor.mode === 'edit' && editor.profileId && (
            <button
              type="button"
              onClick={() => void handleDelete(editor.profileId!)}
              className="sf-focus-ring cursor-pointer min-h-10 px-3.5 py-2.5 rounded-lg border border-red-500/35 bg-[var(--sf-danger-bg)] text-[var(--sf-danger)] hover:opacity-90 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <PikaIcon icon={DeleteDustbin01Icon} size={14} strokeWidth={1.9} />
              <span>Delete</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setEditor(null)}
            className="sf-focus-ring cursor-pointer min-h-10 px-3.5 py-2.5 rounded-lg border border-[var(--sf-border-strong)] bg-[var(--sf-surface)] hover:bg-[var(--sf-surface-subtle)] text-[13px] font-medium text-[var(--sf-ink)] transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-medium tracking-[-0.015em] text-[var(--sf-ink)]">
            Profiles ({profiles.length})
          </h2>
          <p className="text-[12px] text-[var(--sf-ink-muted)] mt-0.5">
            Select a saved profile or Random Data.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="sf-focus-ring cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--sf-accent)] hover:bg-[var(--sf-accent-hover)] text-[var(--sf-accent-ink)] text-[12.5px] font-medium transition-colors shrink-0"
        >
          <PikaIcon icon={PlusIcon} size={14} strokeWidth={2} />
          <span>New</span>
        </button>
      </div>

      {error && (
        <p role="alert" className="text-[12.5px] text-[var(--sf-danger)]">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          const isRandom =
            profile.mode === 'random' || profile.id === RANDOM_PROFILE_ID;
          const dotClass =
            ACCENT_OPTIONS.find((a) => a.id === profile.accent)?.dotClass ??
            'bg-blue-500';

          return (
            <div
              key={profile.id}
              className={[
                'sf-card p-3.5 transition-colors',
                isActive
                  ? 'border-[var(--sf-accent)] bg-[var(--sf-accent-soft)]/40'
                  : 'hover:border-[var(--sf-border-strong)]',
              ].join(' ')}
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => void onSelectProfile(profile.id)}
                  aria-pressed={isActive}
                  className="sf-focus-ring cursor-pointer flex-1 min-w-0 text-left rounded-lg p-0.5"
                >
                  <div className="flex items-center gap-2">
                    {isRandom ? (
                      <PikaIcon
                        icon={SparkleAi01Icon}
                        size={14}
                        strokeWidth={1.9}
                        className="text-emerald-500 shrink-0"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`}
                      />
                    )}
                    <span className="text-[13.5px] font-medium tracking-[-0.01em] text-[var(--sf-ink)] truncate">
                      {profile.name}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--sf-accent-text)] shrink-0">
                        <PikaIcon icon={CheckTickCircleIcon} size={12} strokeWidth={2} />
                        Active
                      </span>
                    )}
                  </div>

                  {isRandom ? (
                    <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[var(--sf-ink-secondary)]">
                      Generates fresh realistic details on each fill.
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[var(--sf-ink-secondary)] line-clamp-2 break-words">
                      {profile.userInfo.trim() ||
                        'No details added yet. Click Edit to add full profile data.'}
                    </p>
                  )}

                  {!isRandom && (() => {
                    const fallbackEmail =
                      profile.tempEmail?.trim() ||
                      extractEmailFromText(profile.userInfo || '');
                    const displayLabel = profile.useTempEmail
                      ? currentGrabMail || 'Temp mail'
                      : fallbackEmail || currentGrabMail || 'Temp mail';
                    const isTemp = profile.useTempEmail || !fallbackEmail;
                    return (
                      <div className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-mono text-[var(--sf-ink-muted)]">
                        <PikaIcon icon={EnvelopeIcon} size={11} strokeWidth={1.85} />
                        <span className="truncate max-w-[170px]">{displayLabel}</span>
                        {isTemp && (
                          <span className="font-sans text-[11px] text-[var(--sf-ink-muted)]">
                            {profile.useTempEmail ? 'Temp' : 'Temp fallback'}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </button>

                {!isRandom && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(profile)}
                      title="Edit profile"
                      aria-label={`Edit ${profile.name}`}
                      className="sf-focus-ring cursor-pointer w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors"
                    >
                      <PikaIcon icon={PencilEditIcon} size={14} strokeWidth={1.85} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(profile.id)}
                      title="Duplicate profile"
                      aria-label={`Duplicate ${profile.name}`}
                      className="sf-focus-ring cursor-pointer w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors"
                    >
                      <PikaIcon icon={CopyIcon} size={14} strokeWidth={1.85} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(profile.id)}
                      title="Delete profile"
                      aria-label={`Delete ${profile.name}`}
                      className="sf-focus-ring cursor-pointer w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-danger)] hover:bg-[var(--sf-danger-bg)] transition-colors"
                    >
                      <PikaIcon icon={DeleteDustbin01Icon} size={14} strokeWidth={1.85} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ProfilesTab;
