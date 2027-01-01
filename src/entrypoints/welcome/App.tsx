import { useEffect, useState } from 'react';
import { storage } from '#imports';
import { PikaIcon } from '@pikaicons/react';
import {
  BotIcon,
  CheckTickCircleIcon,
  EnvelopeIcon,
  KeyLeftIcon,
  LaptopIcon,
  MoonIcon,
  ServerIcon,
  ShieldCheckIcon,
  SparkleAi01Icon,
  SunIcon,
  UserCircleIcon,
} from '@pikaicons/core-free';
import Links from '@/components/Links';
import Logo from '@/components/Logo';
import {
  DEFAULT_PREFERENCES,
  getPreferences,
  SmartFormPreferences,
  STORAGE_KEYS,
  ThemeMode,
} from '@/lib/storage';

const SETUP_STEPS = [
  {
    step: '1',
    icon: KeyLeftIcon,
    title: 'Choose your AI provider',
    body: 'Pick OpenRouter Free (:free models including openrouter/free), or your own local Ollama / LM Studio / OpenAI-compatible endpoint with zero external calls.',
  },
  {
    step: '2',
    icon: UserCircleIcon,
    title: 'Set up one or more profiles',
    body: 'Save separate personas for work, personal signups, or QA testing. Switch active profiles in one click — only the active profile is sent when filling.',
  },
  {
    step: '3',
    icon: EnvelopeIcon,
    title: 'Optional GrabMail temp email & inbox',
    body: 'Use your @grabmail.io address to auto-fill email inputs and read incoming emails directly inside SmartForm.',
  },
  {
    step: '4',
    icon: SparkleAi01Icon,
    title: 'Fill any form while keeping control',
    body: 'Right-click any form field and select Fill with SmartForm. Passwords, files, and payment inputs are never touched.',
  },
] as const;

function WelcomeApp() {
  const [theme, setTheme] = useState<ThemeMode>('system');

  useEffect(() => {
    void getPreferences()
      .then((prefs) => setTheme(prefs.theme))
      .catch(() => {});

    return storage.watch<SmartFormPreferences>(STORAGE_KEYS.preferences, (val) => {
      if (val?.theme) setTheme(val.theme);
    });
  }, []);

  useEffect(() => {
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, [theme]);

  const handleSetTheme = async (next: ThemeMode) => {
    setTheme(next);
    const current = await getPreferences().catch(() => DEFAULT_PREFERENCES);
    await storage.setItem(STORAGE_KEYS.preferences, {
      ...current,
      theme: next,
    });
  };

  return (
    <div className="min-h-screen bg-[var(--sf-canvas)] text-[var(--sf-ink)] px-4 py-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        {/* Hero */}
        <header className="sf-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
          <div className="flex items-start gap-4">
            <Logo size={48} className="shrink-0" />
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--sf-accent-soft)] text-[var(--sf-accent)] text-[11.5px] font-semibold mb-2">
                <span>SmartForm 2.0</span>
              </div>
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--sf-ink)]">
                Intelligent form filling, kept completely local
              </h1>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--sf-ink-secondary)] max-w-xl">
                Fill web forms and Google Forms using OpenRouter free models or local LLMs — paired with a built-in GrabMail temp email inbox.
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Theme mode"
            className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] self-start shrink-0"
          >
            {(
              [
                { id: 'system', label: 'System', icon: LaptopIcon },
                { id: 'light', label: 'Light', icon: SunIcon },
                { id: 'dark', label: 'Dark', icon: MoonIcon },
              ] as const
            ).map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void handleSetTheme(opt.id)}
                  className={[
                    'sf-focus-ring cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium transition-colors',
                    active
                      ? 'bg-[var(--sf-surface)] text-[var(--sf-ink)] border border-[var(--sf-border-strong)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                      : 'text-[var(--sf-ink-secondary)] border border-transparent hover:text-[var(--sf-ink)]',
                  ].join(' ')}
                >
                  <PikaIcon icon={opt.icon} size={12} strokeWidth={1.9} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Privacy Guarantees */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sf-card p-4 flex items-start gap-3">
            <PikaIcon
              icon={ShieldCheckIcon}
              size={18}
              strokeWidth={1.85}
              className="text-[var(--sf-accent)] shrink-0 mt-0.5"
            />
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--sf-ink)]">
                Local storage only
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--sf-ink-secondary)] leading-relaxed">
                Profiles, keys, and settings stay in browser.storage.local with zero tracking.
              </p>
            </div>
          </div>

          <div className="sf-card p-4 flex items-start gap-3">
            <PikaIcon
              icon={BotIcon}
              size={18}
              strokeWidth={1.85}
              className="text-[var(--sf-accent)] shrink-0 mt-0.5"
            />
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--sf-ink)]">
                Free &amp; local BYOK
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--sf-ink-secondary)] leading-relaxed">
                Built-in OpenRouter :free picker plus Ollama &amp; LM Studio support.
              </p>
            </div>
          </div>

          <div className="sf-card p-4 flex items-start gap-3">
            <PikaIcon
              icon={CheckTickCircleIcon}
              size={18}
              strokeWidth={1.85}
              className="text-[var(--sf-accent)] shrink-0 mt-0.5"
            />
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--sf-ink)]">
                Never auto-submits
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--sf-ink-secondary)] leading-relaxed">
                Review every filled value before submitting. Protected against double-clicks.
              </p>
            </div>
          </div>
        </section>

        {/* 4-Step Setup */}
        <section className="sf-card p-6 flex flex-col gap-4">
          <h2 className="text-[15px] font-semibold text-[var(--sf-ink)]">
            Quickstart in 4 steps
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {SETUP_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl p-4 bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] flex flex-col gap-2"
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[var(--sf-accent)] text-[var(--sf-accent-ink)] text-[12px] font-bold inline-flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <PikaIcon
                    icon={item.icon}
                    size={16}
                    strokeWidth={1.85}
                    className="text-[var(--sf-ink-secondary)] shrink-0"
                  />
                  <h3 className="text-[13.5px] font-semibold text-[var(--sf-ink)]">
                    {item.title}
                  </h3>
                </div>
                <p className="text-[12.5px] leading-[1.55] text-[var(--sf-ink-secondary)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Local LLM & GrabMail Notes */}
        <section className="sf-card p-5 flex flex-col sm:flex-row gap-4 justify-between">
          <div className="flex items-start gap-3">
            <PikaIcon
              icon={ServerIcon}
              size={18}
              strokeWidth={1.85}
              className="text-[var(--sf-ink-secondary)] shrink-0 mt-0.5"
            />
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--sf-ink)]">
                Using local Ollama or LM Studio?
              </h3>
              <p className="mt-1 text-[12.5px] text-[var(--sf-ink-secondary)] leading-relaxed">
                Select <strong>Custom / Local</strong> in Settings, click the Ollama preset (
                <code className="font-mono text-[11.5px]">http://localhost:11434/v1</code>
                ), leave API key empty, and ensure{' '}
                <code className="font-mono text-[11.5px]">OLLAMA_ORIGINS=*</code> is set if browser requests are blocked by CORS.
              </p>
            </div>
          </div>
        </section>

        <footer className="px-1 flex items-center justify-between gap-3 text-[12px] text-[var(--sf-ink-muted)]">
          <span>Click the SmartForm extension icon in your toolbar to get started.</span>
          <Links />
        </footer>
      </div>
    </div>
  );
}

export default WelcomeApp;
