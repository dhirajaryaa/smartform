import ConfigForm from '@/components/ConfigForm';
import Links from '@/components/Links';
import Logo from '@/components/Logo';
import useFormData from '@/hooks/useFormData';

function App() {
  const { formData, setFormData, savedData, isLoaded, isDirty, saveFormData } =
    useFormData();

  const hasSavedKey = savedData.apiKey.trim().length > 0;

  const statusMeta = !isLoaded
    ? { dot: 'bg-[var(--sf-ink-muted)]', label: 'Loading' }
    : isDirty
      ? { dot: 'bg-[var(--sf-warn)]', label: 'Unsaved' }
      : hasSavedKey
        ? { dot: 'bg-[var(--sf-success)]', label: 'Ready' }
        : { dot: 'bg-[var(--sf-ink-muted)]', label: 'API key needed' };

  return (
    <div className="sf-shell">
      <header className="px-4 py-3 border-b border-[var(--sf-border)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <Logo size={24} decorative />
          <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--sf-ink)] whitespace-nowrap">
            SmartForm
          </h1>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-[var(--sf-ink-secondary)] whitespace-nowrap shrink-0">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`}
          />
          <span>{statusMeta.label}</span>
        </div>
      </header>

      <main className="px-4 py-3.5 flex-1">
        <ConfigForm
          formData={formData}
          setFormData={setFormData}
          savedData={savedData}
          isDirty={isDirty}
          saveFormData={saveFormData}
        />
      </main>

      <footer className="px-4 py-2 border-t border-[var(--sf-border)] flex items-center justify-between gap-3">
        <span className="text-xs text-[var(--sf-ink-muted)] whitespace-nowrap">
          SmartForm 1.1
        </span>
        <Links />
      </footer>
    </div>
  );
}

export default App;
