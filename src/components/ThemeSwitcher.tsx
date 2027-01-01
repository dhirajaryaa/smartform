import { useRef } from 'react';
import { PikaIcon } from '@pikaicons/react';
import { LaptopIcon, MoonIcon, SunIcon } from '@pikaicons/core-free';
import { ThemeMode } from '@/lib/storage';

const THEME_OPTIONS: ReadonlyArray<{
  id: ThemeMode;
  label: string;
  icon: typeof LaptopIcon;
}> = [
  { id: 'system', label: 'System', icon: LaptopIcon },
  { id: 'light', label: 'Light', icon: SunIcon },
  { id: 'dark', label: 'Dark', icon: MoonIcon },
];

interface ThemeSwitcherProps {
  value: ThemeMode;
  onChange: (next: ThemeMode) => void;
  /** Compact popup sizing keeps labels visible inside the 400px popup shell. */
  compact?: boolean;
}

/**
 * Unboxed underline radio switcher for System / Light / Dark appearance modes.
 */
function ThemeSwitcher({
  value,
  onChange,
  compact = false,
}: ThemeSwitcherProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = THEME_OPTIONS.findIndex((opt) => opt.id === value);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % THEME_OPTIONS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex =
        (currentIndex - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = THEME_OPTIONS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    onChange(THEME_OPTIONS[nextIndex].id);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      onKeyDown={handleKeyDown}
      className="inline-flex items-center gap-1 shrink-0"
    >
      {THEME_OPTIONS.map((opt, index) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${opt.label} theme`}
            title={`${opt.label} theme`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.id)}
            className={[
              'sf-focus-ring cursor-pointer relative inline-flex items-center justify-center gap-1.5 rounded-t-md font-medium transition-colors select-none',
              compact
                ? 'px-2 pb-1.5 pt-1 text-[12px]'
                : 'px-2.5 pb-2 pt-1.5 text-[13px]',
              active
                ? 'text-[var(--sf-accent-text)]'
                : 'text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)]',
            ].join(' ')}
          >
            <PikaIcon
              icon={opt.icon}
              size={compact ? 12 : 13}
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span className={compact ? undefined : 'sr-only sm:not-sr-only'}>
              {opt.label}
            </span>
            <span
              aria-hidden="true"
              className={[
                'absolute inset-x-1.5 bottom-0 h-[2px] rounded-full transition-colors',
                active ? 'bg-[var(--sf-accent-text)]' : 'bg-transparent',
              ].join(' ')}
            />
          </button>
        );
      })}
    </div>
  );
}

export default ThemeSwitcher;
