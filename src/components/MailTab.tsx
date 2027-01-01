import { useState } from 'react';
import { PikaIcon } from '@pikaicons/react';
import {
  AlertCircleIcon,
  ChevronLeftIcon,
  CopyCopiedIcon,
  CopyIcon,
  DeleteDustbin01Icon,
  EnvelopeIcon,
  RefreshIcon,
} from '@pikaicons/core-free';
import MarkdownBody from '@/components/MarkdownBody';
import { GrabMailMessageDetail } from '@/lib/grabmail';
import { GrabMailState, SmartFormPreferences } from '@/lib/storage';

interface MailTabProps {
  mailState: GrabMailState;
  preferences: SmartFormPreferences;
  isBusy: boolean;
  isRefreshing: boolean;
  actionNotice: string | null;
  effectiveAddress: string;
  selectedMessage: GrabMailMessageDetail | null;
  onClearSelectedMessage: () => void;
  onGenerateAddress: () => Promise<string>;
  onUpdatePreferences: (patch: Partial<SmartFormPreferences>) => Promise<void>;
  onPollNow: () => Promise<unknown>;
  onOpenMessage: (id: string) => Promise<void>;
  onDeleteMessage: (id: string) => Promise<void>;
  onClearInbox: () => Promise<void>;
}

function formatMessageTime(isoDate: string): string {
  if (!isoDate) return '';
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return isoDate;
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function MailTab({
  mailState,
  preferences,
  isBusy,
  isRefreshing,
  actionNotice,
  effectiveAddress,
  selectedMessage,
  onClearSelectedMessage,
  onGenerateAddress,
  onUpdatePreferences,
  onPollNow,
  onOpenMessage,
  onDeleteMessage,
  onClearInbox,
}: MailTabProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const copyEmail = async () => {
    if (!effectiveAddress) return;
    try {
      await navigator.clipboard.writeText(effectiveAddress);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Ignore clipboard error in restricted environment
    }
  };

  if (selectedMessage) {
    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClearSelectedMessage}
            className="sf-focus-ring cursor-pointer inline-flex items-center gap-1 px-2 py-1 -ml-1 rounded-md text-[12.5px] font-medium text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors"
          >
            <PikaIcon icon={ChevronLeftIcon} size={15} strokeWidth={1.9} />
            <span>Inbox</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onDeleteMessage(selectedMessage.id)}
            title="Delete message"
            aria-label="Delete message"
            className="sf-focus-ring cursor-pointer w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-danger)] hover:bg-[var(--sf-danger-bg)] transition-colors disabled:opacity-50"
          >
            <PikaIcon icon={DeleteDustbin01Icon} size={14} strokeWidth={1.85} />
          </button>
        </div>

        <div className="sf-card flex-1 min-h-0 p-3.5 flex flex-col gap-2.5">
          <div className="shrink-0">
            <h3 className="text-[13.5px] font-semibold text-[var(--sf-ink)] leading-snug break-words select-text">
              {selectedMessage.subject}
            </h3>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11.5px] text-[var(--sf-ink-muted)]">
              <span className="truncate select-text">{selectedMessage.from}</span>
              <span className="shrink-0">{formatMessageTime(selectedMessage.date)}</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 pt-2.5 border-t border-[var(--sf-border)] overflow-y-auto sf-scroll pr-1 select-text">
            <MarkdownBody
              markdown={selectedMessage.markdown || selectedMessage.text}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      {/* Compact Persistent Email Strip */}
      <section className="sf-card p-2.5 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5 rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] pl-2.5 pr-1.5 py-1">
          <span className="font-mono text-[12px] text-[var(--sf-ink)] truncate select-all">
            {effectiveAddress || 'Generating…'}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!effectiveAddress}
              onClick={() => void copyEmail()}
              className="sf-focus-ring cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium text-[var(--sf-accent-text)] hover:bg-[var(--sf-accent-soft)] transition-colors disabled:opacity-50"
            >
              <PikaIcon
                icon={copiedEmail ? CopyCopiedIcon : CopyIcon}
                size={13}
                strokeWidth={1.9}
              />
              <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
            </button>

            <span aria-hidden="true" className="w-px h-3.5 bg-[var(--sf-border)]" />

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onGenerateAddress()}
              title="Generate new email address"
              aria-label="Generate new email address"
              className="sf-focus-ring cursor-pointer w-6 h-6 rounded inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-hover)] transition-colors disabled:opacity-50"
            >
              <PikaIcon icon={RefreshIcon} size={12} strokeWidth={1.9} />
            </button>
          </div>
        </div>

        <label className="cursor-pointer inline-flex items-center gap-1.5 px-0.5 text-[11.5px] text-[var(--sf-ink-secondary)] select-none w-fit">
          <input
            type="checkbox"
            checked={preferences.autoFillTempEmail}
            onChange={(e) =>
              void onUpdatePreferences({ autoFillTempEmail: e.target.checked })
            }
            className="w-3.5 h-3.5 accent-[var(--sf-accent)] cursor-pointer"
          />
          <span>Auto-fill email</span>
        </label>
      </section>

      {/* Big Minimal Inbox */}
      <section className="sf-card flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="px-3 py-2 border-b border-[var(--sf-border)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-[12.5px] font-semibold text-[var(--sf-ink)]">
              Inbox
            </h2>
            <span className="text-[11.5px] text-[var(--sf-ink-muted)] tabular-nums">
              ({mailState.messages.length})
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {mailState.messages.length > 0 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onClearInbox()}
                title="Clear inbox"
                aria-label="Clear inbox"
                className="sf-focus-ring cursor-pointer w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-danger)] hover:bg-[var(--sf-danger-bg)] transition-colors disabled:opacity-50"
              >
                <PikaIcon icon={DeleteDustbin01Icon} size={13} strokeWidth={1.9} />
              </button>
            )}

            <button
              type="button"
              disabled={!mailState.address || isBusy}
              onClick={() => void onPollNow()}
              title="Refresh inbox"
              aria-label="Refresh inbox"
              className="sf-focus-ring cursor-pointer w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--sf-ink-secondary)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors disabled:opacity-50"
            >
              <PikaIcon
                icon={RefreshIcon}
                size={14}
                strokeWidth={1.9}
                className={isRefreshing ? 'animate-spin' : ''}
              />
            </button>
          </div>
        </div>

        {actionNotice && (
          <div className="px-3 py-1.5 border-b border-[var(--sf-border)] bg-[var(--sf-warn-bg)]/60 flex items-center gap-1.5 text-[11.5px] text-[var(--sf-warn)] shrink-0">
            <PikaIcon icon={AlertCircleIcon} size={12} strokeWidth={1.9} className="shrink-0" />
            <span className="truncate">{actionNotice}</span>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto sf-scroll">
          {mailState.messages.length === 0 ? (
            <div className="h-full min-h-[210px] px-4 flex flex-col items-center justify-center text-center gap-2">
              <div className="w-9 h-9 rounded-full bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] flex items-center justify-center text-[var(--sf-ink-muted)]">
                <PikaIcon icon={EnvelopeIcon} size={17} strokeWidth={1.75} />
              </div>
              <p className="text-[12.5px] text-[var(--sf-ink-muted)]">
                No emails yet
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--sf-border)]">
              {mailState.messages.map((msg) => (
                <div
                  key={msg.id}
                  className="px-3 py-2.5 hover:bg-[var(--sf-surface-subtle)]/70 transition-colors flex items-start gap-2"
                >
                  <button
                    type="button"
                    onClick={() => void onOpenMessage(msg.id)}
                    className="sf-focus-ring cursor-pointer flex-1 min-w-0 text-left rounded"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[var(--sf-ink)] truncate">
                        {msg.subject}
                      </span>
                      <span className="text-[11px] text-[var(--sf-ink-muted)] shrink-0">
                        {formatMessageTime(msg.date)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--sf-ink-secondary)] truncate">
                      {msg.from}
                    </p>
                    {msg.snippet && (
                      <p className="mt-1 text-[11.5px] text-[var(--sf-ink-muted)] line-clamp-1">
                        {msg.snippet}
                      </p>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteMessage(msg.id)}
                    title="Delete message"
                    aria-label={`Delete message ${msg.subject}`}
                    className="sf-focus-ring cursor-pointer w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--sf-ink-muted)] hover:text-[var(--sf-danger)] hover:bg-[var(--sf-danger-bg)] transition-colors shrink-0"
                  >
                    <PikaIcon icon={DeleteDustbin01Icon} size={13} strokeWidth={1.85} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default MailTab;
