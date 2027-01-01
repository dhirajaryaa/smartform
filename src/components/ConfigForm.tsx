import { useEffect, useRef, useState } from 'react';
import { browser } from '#imports';
import { Check, Eye, EyeOff, Loader2, TextCursorInput } from 'lucide-react';
import { aiModal } from '@/ai/providers';
import { ActiveProvider, ConfigFormValue } from '@/hooks/useFormData';

const PROVIDER_OPTIONS: ReadonlyArray<{
  id: ActiveProvider;
  label: string;
  model: string;
}> = [
  { id: 'groqai', label: 'Groq', model: aiModal.groqai },
  { id: 'gemini', label: 'Gemini', model: aiModal.gemini },
];

interface ConfigFormProps {
  formData: ConfigFormValue;
  setFormData: React.Dispatch<React.SetStateAction<ConfigFormValue>>;
  savedData: ConfigFormValue;
  isDirty: boolean;
  saveFormData: (nextValue: ConfigFormValue) => Promise<ConfigFormValue>;
}

type StatusNotice =
  | { tone: 'success'; text: string }
  | { tone: 'error'; text: string }
  | { tone: 'info'; text: string }
  | null;

function ConfigForm({
  formData,
  setFormData,
  savedData,
  isDirty,
  saveFormData,
}: ConfigFormProps) {
  const [isHidden, setIsHidden] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);
  const [notice, setNotice] = useState<StatusNotice>(null);

  const apiKeyInputRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showTransientNotice = (nextNotice: StatusNotice, durationMs = 3200) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(nextNotice);
    if (nextNotice && durationMs > 0) {
      noticeTimerRef.current = window.setTimeout(() => {
        setNotice(null);
        noticeTimerRef.current = null;
      }, durationMs);
    }
  };

  const activeProviderLabel =
    PROVIDER_OPTIONS.find((opt) => opt.id === formData.provider)?.label ?? 'Groq';

  const handleProviderChange = (provider: ActiveProvider) => {
    setFormData((prev) => ({ ...prev, provider }));
    setNotice(null);
  };

  const handleTextChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    if (name === 'apiKey' && apiKeyError && value.trim().length > 0) {
      setApiKeyError(null);
    }
    setNotice(null);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleClearProfile = () => {
    setFormData((prev) => ({ ...prev, userInfo: '' }));
    setNotice(null);
  };

  const submitHandler = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedKey = formData.apiKey.trim();
    const hasProfile = formData.userInfo.trim().length > 0;
    const hadSavedKey = savedData.apiKey.trim().length > 0;

    if (!trimmedKey && !hasProfile && !hadSavedKey) {
      setApiKeyError(`Enter your ${activeProviderLabel} API key to save settings.`);
      apiKeyInputRef.current?.focus();
      return;
    }

    setApiKeyError(null);
    setIsSaving(true);

    try {
      await saveFormData(formData);
      if (trimmedKey) {
        showTransientNotice({ tone: 'success', text: 'Settings saved' });
      } else {
        showTransientNotice({
          tone: 'info',
          text: 'Saved. Add an API key when you are ready to fill forms.',
        }, 4500);
      }
    } catch {
      showTransientNotice({
        tone: 'error',
        text: 'Could not save settings to browser storage.',
      }, 0);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFillActivePage = async () => {
    const trimmedKey = formData.apiKey.trim();
    if (!trimmedKey) {
      setApiKeyError(`Add a ${activeProviderLabel} API key before filling a form.`);
      apiKeyInputRef.current?.focus();
      return;
    }

    setApiKeyError(null);
    setIsFilling(true);

    try {
      if (isDirty) {
        await saveFormData(formData);
      }

      if (typeof browser?.tabs?.query !== 'function') {
        showTransientNotice({
          tone: 'info',
          text: 'Open SmartForm from your browser toolbar on a webpage to fill forms.',
        }, 4500);
        return;
      }

      const [activeTab] = await browser.tabs.query({
        active: true,
        currentWindow: true,
      });

      if (!activeTab?.id) {
        showTransientNotice({
          tone: 'error',
          text: 'No active browser tab found.',
        }, 0);
        return;
      }

      const response = (await browser.tabs.sendMessage(activeTab.id, {
        action: 'get-form-fields',
        respondImmediately: true,
      })) as { status?: string; message?: string } | undefined;

      if (response?.status === 'started') {
        window.close();
        return;
      }

      if (response?.status === 'no-form') {
        showTransientNotice({
          tone: 'error',
          text: response.message || 'No fillable form fields found on this page.',
        }, 0);
        return;
      }

      showTransientNotice({
        tone: 'error',
        text: 'Reload this webpage and try again.',
      }, 0);
    } catch {
      showTransientNotice({
        tone: 'error',
        text: 'Cannot access this tab. Open or reload a regular webpage with a form.',
      }, 0);
    } finally {
      setIsFilling(false);
    }
  };

  return (
    <form className="flex flex-col gap-3.5" onSubmit={submitHandler} noValidate>
      <fieldset className="m-0 border-0 p-0">
        <legend className="block text-[13px] font-medium text-[var(--sf-ink)] mb-1.5">
          AI provider
        </legend>
        <div
          role="radiogroup"
          aria-label="AI provider"
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)]"
        >
          {PROVIDER_OPTIONS.map((option) => {
            const selected = formData.provider === option.id;
            return (
              <label
                key={option.id}
                className={[
                  'cursor-pointer rounded-md px-3 py-1.5 transition-colors select-none',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--sf-ring)] has-[:focus-visible]:outline-offset-1',
                  selected
                    ? 'bg-[var(--sf-surface)] text-[var(--sf-ink)] border border-[var(--sf-border-strong)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                    : 'bg-transparent text-[var(--sf-ink-secondary)] border border-transparent hover:text-[var(--sf-ink)]',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name="provider"
                  value={option.id}
                  checked={selected}
                  onChange={() => handleProviderChange(option.id)}
                  className="sr-only"
                />
                <span className="block text-[13px] font-medium leading-tight">
                  {option.label}
                </span>
                <span className="block text-xs text-[var(--sf-ink-muted)] leading-tight mt-0.5 truncate">
                  {option.model}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label
          htmlFor="apiKey"
          className="block text-[13px] font-medium text-[var(--sf-ink)] mb-1.5"
        >
          API key
        </label>
        <div
          className="sf-input-well rounded-lg flex items-center pr-1"
          data-invalid={Boolean(apiKeyError)}
        >
          <input
            ref={apiKeyInputRef}
            id="apiKey"
            name="apiKey"
            type={isHidden ? 'password' : 'text'}
            value={formData.apiKey}
            onChange={handleTextChange}
            placeholder={`Enter your ${activeProviderLabel} API key`}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(apiKeyError)}
            aria-describedby={apiKeyError ? 'apiKey-error' : 'apiKey-hint'}
            className="w-full min-w-0 bg-transparent px-3 py-2 text-[13.5px] leading-5 text-[var(--sf-ink)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setIsHidden((prev) => !prev)}
            aria-label={isHidden ? 'Show API key' : 'Hide API key'}
            aria-pressed={!isHidden}
            className="sf-focus-ring cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-md text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors shrink-0"
          >
            {isHidden ? (
              <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
        {apiKeyError ? (
          <p
            id="apiKey-error"
            role="alert"
            className="mt-1.5 text-xs leading-[1.45] text-[var(--sf-danger)]"
          >
            {apiKeyError}
          </p>
        ) : (
          <p
            id="apiKey-hint"
            className="mt-1.5 text-xs leading-[1.45] text-[var(--sf-ink-muted)]"
          >
            Stored locally in this browser for {activeProviderLabel} requests.
          </p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label
            htmlFor="userInfo"
            className="text-[13px] font-medium text-[var(--sf-ink)]"
          >
            Profile details
          </label>
          {formData.userInfo.length > 0 && (
            <button
              type="button"
              onClick={handleClearProfile}
              className="sf-focus-ring cursor-pointer min-h-6 inline-flex items-center text-xs text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] rounded px-2 py-0.5 transition-colors"
            >
              Clear
            </button>
          )}
        </div>
        <div className="sf-input-well rounded-lg">
          <textarea
            id="userInfo"
            name="userInfo"
            rows={3}
            value={formData.userInfo}
            onChange={handleTextChange}
            placeholder="Name, email, phone, role, or notes to reuse across forms"
            aria-describedby="userInfo-hint"
            className="block w-full bg-transparent px-3 py-2 text-[13.5px] leading-[1.45] text-[var(--sf-ink)] focus:outline-none resize-y min-h-[78px] max-h-[160px]"
          />
        </div>
        <p
          id="userInfo-hint"
          className="mt-1.5 text-xs leading-[1.45] text-[var(--sf-ink-muted)]"
        >
          Matches known fields; others get realistic sample values.
        </p>
      </div>

      <div className="pt-0.5 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={isSaving || isFilling}
            className="sf-focus-ring cursor-pointer flex-1 min-h-9 px-4 py-2 rounded-lg bg-[var(--sf-accent)] hover:bg-[var(--sf-accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-[var(--sf-accent-ink)] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors active:scale-[0.99]"
          >
            {isSaving ? (
              <>
                <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden="true" />
                <span>Saving</span>
              </>
            ) : notice?.tone === 'success' && !isDirty ? (
              <>
                <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save settings</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleFillActivePage}
            disabled={isSaving || isFilling}
            className="sf-focus-ring cursor-pointer min-h-9 px-3.5 py-2 rounded-lg border border-[var(--sf-border-strong)] bg-[var(--sf-surface)] hover:bg-[var(--sf-surface-subtle)] disabled:opacity-60 disabled:cursor-not-allowed text-[var(--sf-ink)] text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors active:scale-[0.99] shrink-0"
          >
            {isFilling ? (
              <Loader2 size={14} strokeWidth={2} className="animate-spin" aria-hidden="true" />
            ) : (
              <TextCursorInput size={14} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Fill form</span>
          </button>
        </div>

        <div aria-live="polite" className="min-h-[18px]">
          {notice ? (
            <p
              role={notice.tone === 'error' ? 'alert' : 'status'}
              className={[
                'text-xs leading-[1.45]',
                notice.tone === 'error'
                  ? 'text-[var(--sf-danger)]'
                  : notice.tone === 'success'
                    ? 'text-[var(--sf-success)]'
                    : 'text-[var(--sf-ink-secondary)]',
              ].join(' ')}
            >
              {notice.text}
            </p>
          ) : (
            <p className="text-xs leading-[1.45] text-[var(--sf-ink-muted)]">
              Or right-click any field and select Fill with SmartForm.
            </p>
          )}
        </div>
      </div>
    </form>
  );
}

export default ConfigForm;
