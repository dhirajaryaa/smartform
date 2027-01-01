import { browser, defineBackground, storage } from '#imports';
import { callAI, testProviderConnection } from '@/ai/adapter';
import { fetchCustomEndpointModels } from '@/ai/custom';
import {
  fetchOpenRouterFreeModels,
  isLocalEndpointUrl,
  PROVIDERS,
} from '@/ai/providers';
import { ProviderName, ResolvedAIConfig } from '@/ai/types';
import {
  deleteGrabMailMessage,
  fetchGrabMailDomains,
  fetchGrabMailMessage,
  GrabMailApiError,
  pollGrabMailMailbox,
} from '@/lib/grabmail';
import {
  checkAndReserveAiSlot,
  checkAndReserveMailSlot,
  clearMailBackoff,
  getRateLimitSnapshot,
  recordAiUpstream429,
  recordMailBackoff,
} from '@/lib/rateLimiter';
import {
  ensureStorageMigrated,
  getActiveProviderConfig,
  getMailState,
  getPreferences,
  getProfilesState,
  GrabMailMessageSummary,
  GrabMailState,
  resolveActiveFillEmail,
  STORAGE_KEYS,
  updateMailState,
} from '@/lib/storage';
import { buildSmartFormPrompt } from '@/utils/prompt';
import {
  INPUT_LIMITS,
  sanitizePlainText,
  validateApiKey,
  validateBaseUrl,
  validateModelId,
} from '@/utils/validation';

const CONTEXT_MENU_FILL_ID = 'smartform-auto-filler';
const LOCK_STALE_MS = 120_000;

interface TabFillLock {
  tabId: number;
  signature: string;
  startedAt: number;
}

const activeTabLocks = new Map<number, TabFillLock>();
let pollInFlight = false;

function acquireTabLock(tabId: number, signature: string): boolean {
  const existing = activeTabLocks.get(tabId);
  if (existing) {
    if (Date.now() - existing.startedAt < LOCK_STALE_MS) {
      return false;
    }
    activeTabLocks.delete(tabId);
  }
  activeTabLocks.set(tabId, {
    tabId,
    signature,
    startedAt: Date.now(),
  });
  return true;
}

function releaseTabLock(tabId: number) {
  activeTabLocks.delete(tabId);
}

async function registerContextMenuSafe() {
  try {
    await browser.contextMenus.removeAll();
  } catch {
    // Ignore if none exist
  }
  try {
    browser.contextMenus.create({
      id: CONTEXT_MENU_FILL_ID,
      title: 'Fill with SmartForm',
      contexts: ['editable', 'page'],
    });
  } catch {
    // Ignore duplicate ID edge cases
  }
}

async function refreshGrabMailInbox(): Promise<{
  state: GrabMailState;
  notice?: string;
}> {
  if (pollInFlight) {
    return { state: await getMailState() };
  }

  pollInFlight = true;
  try {
    const mailState = await getMailState();
    const address = mailState.address.trim();

    if (!address) {
      return { state: mailState };
    }

    const gate = await checkAndReserveMailSlot(true, address);
    if (!gate.allowed) {
      if (gate.reason === 'mail_backoff') {
        const retryAt = Date.now() + gate.waitMs;
        const updated = await updateMailState({
          pollStatus: 'rate_limited',
          retryAfterUntil: retryAt,
          statusMessage: gate.message ?? 'Temp mail rate limited.',
        });
        return { state: updated, notice: gate.message };
      }

      return { state: mailState, notice: gate.message };
    }

    const mailboxRes = await pollGrabMailMailbox(
      address,
      mailState.apiKey || undefined,
      20,
    );
    await clearMailBackoff();

    const existingMap = new Map<string, GrabMailMessageSummary>(
      mailState.messages.map((m) => [m.id, m]),
    );

    const mergedMessages: GrabMailMessageSummary[] = mailboxRes.messages.map((msg) => {
      const cached = existingMap.get(msg.id);
      if (cached && cached.text !== undefined) {
        return {
          ...msg,
          text: cached.text,
          markdown: cached.markdown,
          snippet: cached.snippet,
        };
      }
      return msg;
    });

    // Hydrate up to 3 new messages that haven't had their body loaded yet
    const toHydrate = mergedMessages
      .filter((m) => m.text === undefined || m.markdown === undefined)
      .slice(0, 3);

    for (const msg of toHydrate) {
      try {
        const detail = await fetchGrabMailMessage(
          msg.id,
          address,
          mailState.apiKey || undefined,
        );
        msg.text = detail.text;
        msg.markdown = detail.markdown;
        msg.snippet = detail.snippet;
      } catch (err) {
        if (err instanceof GrabMailApiError && err.status === 429) {
          break;
        }
      }
    }

    const nextState = await updateMailState((prev) => ({
      ...prev,
      alias: mailboxRes.alias ?? prev.alias,
      messages: mergedMessages,
      lastCheckedAt: Date.now(),
      consecutiveErrors: 0,
      retryAfterUntil: null,
      rateLimitRemaining: mailboxRes.rateLimitRemaining,
      dailyLimitRemaining: mailboxRes.dailyLimitRemaining,
      pollStatus: 'idle',
      statusMessage: '',
    }));

    return { state: nextState };
  } catch (err) {
    const prev = await getMailState();
    const message =
      err instanceof Error ? err.message : 'Could not reach temp mail service.';
    const status = err instanceof GrabMailApiError ? err.status : 0;

    if (status === 401 || status === 402 || status === 403 || status === 404) {
      const errored = await updateMailState({
        pollStatus: 'error',
        retryAfterUntil: null,
        statusMessage: message,
      });
      return { state: errored, notice: message };
    }

    const consecutive = prev.consecutiveErrors + 1;
    const explicitRetryMs = err instanceof GrabMailApiError ? err.retryAfterMs : undefined;
    const { retryUntil } = await recordMailBackoff(
      consecutive,
      explicitRetryMs,
    );

    const updated = await updateMailState({
      consecutiveErrors: consecutive,
      retryAfterUntil: retryUntil,
      pollStatus: status === 429 ? 'rate_limited' : 'error',
      statusMessage: message,
    });

    return { state: updated, notice: message };
  } finally {
    pollInFlight = false;
  }
}

export default defineBackground(() => {
  void ensureStorageMigrated().then(() => registerContextMenuSafe());

  browser.runtime.onInstalled.addListener(async (details) => {
    await ensureStorageMigrated();
    await registerContextMenuSafe();

    if (details.reason === 'install') {
      const existingInstall = await storage.getItem<string>(STORAGE_KEYS.installDate);
      if (!existingInstall) {
        await storage.setItem(STORAGE_KEYS.installDate, new Date().toISOString());
      }
      try {
        const welcomeUrl = browser.runtime.getURL('/welcome.html');
        await browser.tabs.create({ url: welcomeUrl });
      } catch {
        // Ignore if tabs.create fails in restricted environment
      }
    }
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab?.id) return;
    if (info.menuItemId === CONTEXT_MENU_FILL_ID) {
      void browser.tabs.sendMessage(tab.id, {
        action: 'get-form-fields',
      });
    }
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    releaseTabLock(tabId);
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      releaseTabLock(tabId);
    }
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const action = message?.action;

    if (action === 'process-field-data') {
      (async () => {
        await ensureStorageMigrated();
        const tabId = sender.tab?.id ?? message.tabId ?? -1;
        const signature =
          typeof message.signature === 'string'
            ? message.signature
            : `tab_${tabId}`;

        if (!acquireTabLock(tabId, signature)) {
          sendResponse({
            status: 'busy',
            message: 'SmartForm is already filling this form…',
          });
          return;
        }

        try {
          const [{ provider, config }, { activeProfile }, prefs, mailState] =
            await Promise.all([
              getActiveProviderConfig(),
              getProfilesState(),
              getPreferences(),
              getMailState(),
            ]);

          const providerMeta = PROVIDERS[provider];
          if (providerMeta.requiresApiKey && !config.apiKey.trim()) {
            sendResponse({
              status: 'error',
              errorCode: 'MISSING_API_KEY',
              message: `Add your ${providerMeta.label} API key in SmartForm Settings first.`,
            });
            return;
          }

          const keyCheck = validateApiKey(
            config.apiKey,
            provider,
            providerMeta.requiresApiKey,
          );
          if (!keyCheck.valid) {
            sendResponse({
              status: 'error',
              errorCode: 'INVALID_API_KEY',
              message: keyCheck.error || 'Invalid API key in Settings.',
            });
            return;
          }

          let cleanBaseUrl = config.baseUrl;
          if (provider === 'custom') {
            const urlCheck = validateBaseUrl(config.baseUrl || '');
            if (!urlCheck.valid) {
              sendResponse({
                status: 'error',
                errorCode: 'INVALID_URL',
                message: urlCheck.error || 'Invalid Base URL in Settings.',
              });
              return;
            }
            cleanBaseUrl = urlCheck.sanitized;
          }

          const modelCheck = validateModelId(config.model, true);
          if (!modelCheck.valid) {
            sendResponse({
              status: 'error',
              errorCode: 'INVALID_MODEL',
              message: modelCheck.error || 'Invalid model ID in Settings.',
            });
            return;
          }

          const isLocal = provider === 'custom' && isLocalEndpointUrl(config.baseUrl);
          const gate = await checkAndReserveAiSlot(isLocal);
          if (!gate.allowed) {
            sendResponse({
              status: 'rate_limited',
              errorCode: 429,
              retryAfterMs: gate.waitMs,
              message: gate.message,
            });
            return;
          }

          const tempEmailForPrompt = resolveActiveFillEmail(
            activeProfile,
            mailState.address,
            prefs.autoFillTempEmail,
          ).email;

          const safePayload =
            message.data && typeof message.data === 'object'
              ? {
                  ...message.data,
                  heading: sanitizePlainText(
                    String(message.data.heading || ''),
                    INPUT_LIMITS.pageHeadingMax,
                    false,
                  ),
                }
              : message.data;

          const prompt = buildSmartFormPrompt({
            mode: activeProfile.mode,
            userInfo: sanitizePlainText(
              activeProfile.userInfo ?? '',
              INPUT_LIMITS.profileUserInfoMax,
              true,
            ),
            tempEmail: sanitizePlainText(
              tempEmailForPrompt,
              INPUT_LIMITS.profileEmailMax,
              false,
            ),
            timezone: String(message.data?.timezone || 'UTC'),
            formDataPayload: safePayload,
          });

          const resolved: ResolvedAIConfig = {
            provider,
            apiKey: keyCheck.sanitized,
            model: modelCheck.sanitized,
            baseUrl: cleanBaseUrl,
          };

          const llmRes = await callAI(prompt, resolved);

          if (!llmRes.success) {
            if (llmRes.errorCode === 429) {
              const waitMs = await recordAiUpstream429(llmRes.retryAfterMs);
              const secs = Math.max(1, Math.ceil(waitMs / 1000));
              sendResponse({
                status: 'rate_limited',
                errorCode: 429,
                retryAfterMs: waitMs,
                message: `${llmRes.message || 'Rate limit reached.'} Retry in ${secs}s.`,
              });
              return;
            }

            sendResponse({
              status: 'error',
              errorCode: llmRes.errorCode,
              message: llmRes.message || 'AI request failed.',
            });
            return;
          }

          let tabHost = 'webpage';
          if (sender.tab?.url) {
            try {
              tabHost = new URL(sender.tab.url).hostname || 'webpage';
            } catch {
              tabHost = 'webpage';
            }
          }

          await storage.setItem(STORAGE_KEYS.lastFillSummary, {
            timestamp: Date.now(),
            tabHost,
            filledCount: Array.isArray(message.data?.formContext)
              ? message.data.formContext.length
              : 0,
            profileName: activeProfile.name,
            provider,
          });

          sendResponse({
            status: 'done',
            data: llmRes.data,
            latencyMs: llmRes.latencyMs,
          });
        } catch (err) {
          sendResponse({
            status: 'error',
            message: err instanceof Error ? err.message : 'Unexpected SmartForm error.',
          });
        } finally {
          releaseTabLock(tabId);
        }
      })();
      return true;
    }

    if (action === 'test-provider-connection') {
      (async () => {
        const payload = message.config as {
          provider: ProviderName;
          apiKey: string;
          model: string;
          baseUrl?: string;
        };
        const provMeta = PROVIDERS[payload.provider];
        const keyCheck = validateApiKey(
          payload.apiKey || '',
          payload.provider,
          provMeta.requiresApiKey,
        );
        if (!keyCheck.valid) {
          sendResponse({ success: false, message: keyCheck.error || 'Invalid API key.' });
          return;
        }
        const modelCheck = validateModelId(
          payload.model || '',
          payload.provider === 'custom',
        );
        if (!modelCheck.valid) {
          sendResponse({ success: false, message: modelCheck.error || 'Invalid model ID.' });
          return;
        }
        let cleanBaseUrl = payload.baseUrl;
        if (payload.provider === 'custom') {
          const urlCheck = validateBaseUrl(payload.baseUrl || '');
          if (!urlCheck.valid) {
            sendResponse({ success: false, message: urlCheck.error || 'Invalid Base URL.' });
            return;
          }
          cleanBaseUrl = urlCheck.sanitized;
        }
        const result = await testProviderConnection({
          provider: payload.provider,
          apiKey: keyCheck.sanitized,
          model: modelCheck.sanitized,
          baseUrl: cleanBaseUrl,
        });
        sendResponse(result);
      })();
      return true;
    }

    if (action === 'fetch-openrouter-free-models') {
      (async () => {
        try {
          const models = await fetchOpenRouterFreeModels();
          await storage.setItem(STORAGE_KEYS.openrouterFreeModels, {
            fetchedAt: Date.now(),
            models,
          });
          sendResponse({ success: true, models });
        } catch (err) {
          sendResponse({
            success: false,
            message:
              err instanceof Error ? err.message : 'Could not fetch OpenRouter free models.',
          });
        }
      })();
      return true;
    }

    if (action === 'fetch-custom-models') {
      (async () => {
        try {
          const urlCheck = validateBaseUrl(String(message.baseUrl || ''));
          if (!urlCheck.valid) {
            sendResponse({
              success: false,
              message: urlCheck.error || 'Invalid Base URL.',
            });
            return;
          }
          const keyCheck = validateApiKey(
            typeof message.apiKey === 'string' ? message.apiKey : '',
            'custom',
            false,
          );
          if (!keyCheck.valid) {
            sendResponse({
              success: false,
              message: keyCheck.error || 'Invalid API key.',
            });
            return;
          }
          const res = await fetchCustomEndpointModels(
            urlCheck.sanitized,
            keyCheck.sanitized || undefined,
          );
          sendResponse({ success: true, ...res });
        } catch (err) {
          sendResponse({
            success: false,
            message:
              err instanceof Error ? err.message : 'Could not fetch models from endpoint.',
          });
        }
      })();
      return true;
    }

    if (action === 'get-rate-limit-status') {
      (async () => {
        const { provider, config } = await getActiveProviderConfig();
        const isLocal = provider === 'custom' && isLocalEndpointUrl(config.baseUrl);
        const snapshot = await getRateLimitSnapshot(isLocal);
        sendResponse({
          ...snapshot,
          tabLocked:
            typeof message.tabId === 'number' && activeTabLocks.has(message.tabId),
        });
      })();
      return true;
    }

    if (action === 'grabmail-fetch-domains') {
      (async () => {
        try {
          const mailState = await getMailState();
          const keyToUse =
            typeof message.apiKey === 'string' ? message.apiKey : mailState.apiKey;
          const result = await fetchGrabMailDomains(keyToUse || undefined);
          const allDomains = [...result.premiumDomains, ...result.publicDomains];
          const updated = await updateMailState((prev) => ({
            ...prev,
            availableDomains: result.publicDomains,
            premiumDomains: result.premiumDomains,
            domain: allDomains.includes(prev.domain)
              ? prev.domain
              : allDomains[0] || 'grabmail.io',
          }));
          sendResponse({ success: true, state: updated, ...result });
        } catch (err) {
          sendResponse({
            success: false,
            message: err instanceof Error ? err.message : 'Failed to load GrabMail domains.',
          });
        }
      })();
      return true;
    }

    if (action === 'grabmail-poll-now') {
      (async () => {
        const mailState = await getMailState();
        if (!mailState.address.trim()) {
          sendResponse({
            success: false,
            message: 'Generate a temp mail address first.',
          });
          return;
        }
        const res = await refreshGrabMailInbox();
        sendResponse({ success: true, ...res });
      })();
      return true;
    }

    if (action === 'grabmail-read-message') {
      (async () => {
        try {
          const mailState = await getMailState();
          const detail = await fetchGrabMailMessage(
            String(message.id || ''),
            String(message.mailbox || mailState.address),
            mailState.apiKey || undefined,
          );
          const updated = await updateMailState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === detail.id
                ? {
                    ...m,
                    seen: true,
                    text: detail.text,
                    markdown: detail.markdown,
                    snippet: detail.snippet,
                  }
                : m,
            ),
          }));
          sendResponse({ success: true, detail, state: updated });
        } catch (err) {
          sendResponse({
            success: false,
            message: err instanceof Error ? err.message : 'Failed to load message.',
          });
        }
      })();
      return true;
    }

    if (action === 'grabmail-delete-message') {
      (async () => {
        try {
          const mailState = await getMailState();
          const id = String(message.id || '');
          await deleteGrabMailMessage(
            id,
            String(message.mailbox || mailState.address),
            mailState.apiKey || undefined,
          );
          const updated = await updateMailState((prev) => ({
            ...prev,
            messages: prev.messages.filter((m) => m.id !== id),
          }));
          sendResponse({ success: true, state: updated });
        } catch (err) {
          sendResponse({
            success: false,
            message: err instanceof Error ? err.message : 'Failed to delete message.',
          });
        }
      })();
      return true;
    }

    if (action === 'grabmail-clear-inbox') {
      (async () => {
        try {
          const mailState = await getMailState();
          const mailbox = String(message.mailbox || mailState.address || '').trim();
          const toDelete = mailState.messages.slice(0, 10);
          for (const msg of toDelete) {
            if (!mailbox) break;
            try {
              await deleteGrabMailMessage(
                msg.id,
                mailbox,
                mailState.apiKey || undefined,
              );
            } catch (err) {
              if (err instanceof GrabMailApiError && err.status === 429) {
                break;
              }
            }
          }
          const updated = await updateMailState({
            messages: [],
            statusMessage: 'Inbox cleared',
          });
          sendResponse({ success: true, state: updated });
        } catch (err) {
          sendResponse({
            success: false,
            message: err instanceof Error ? err.message : 'Failed to clear inbox.',
          });
        }
      })();
      return true;
    }
  });
});
