import { browser, storage } from '#imports';
import { getActiveForm } from '@/lib/getActiveForm';
import { setFieldValue } from '@/lib/setFieldValue';
import {
  DEFAULT_PREFERENCES,
  getMailState,
  getPreferences,
  getProfilesState,
  resolveActiveFillEmail,
  SmartFormPreferences,
  STORAGE_KEYS,
} from '@/lib/storage';
import {
  removeFormActiveStyle,
  setBeamTheme,
  setFormActiveStyle,
} from '@/utils/formStyle';
import { getEditableField } from '@/utils/getEditableField';
import { FieldContext, getFieldContext } from '@/utils/getFieldContext';
import { supportedField } from '@/utils/getSupportedField';
import { parseLLMFieldPayload } from '@/utils/json';
import { INPUT_LIMITS, sanitizePlainText } from '@/utils/validation';
import { setToastTheme, showToast } from './toast';

interface IndexedField {
  el: HTMLElement;
  id: string;
  context: FieldContext;
}

const RECENT_FILL_COOLDOWN_MS = 4000;

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main(ctx) {
    const inFlightForms = new WeakSet<HTMLElement>();
    const recentSignatures = new Map<string, number>();

    function computeSignature(form: HTMLElement, fields: IndexedField[]): string {
      const formKey = form.id || form.getAttribute('name') || form.tagName;
      const fieldKey = fields
        .map((f) => `${f.id}:${f.context.type}:${f.context.label}`)
        .join('|');
      return `${window.location.pathname}::${formKey}::${fieldKey}`;
    }

    void getPreferences()
      .then((prefs) => {
        setToastTheme(prefs.theme);
        setBeamTheme(prefs.theme);
      })
      .catch(() => {});

    const unwatchPrefs = storage.watch<SmartFormPreferences>(
      STORAGE_KEYS.preferences,
      (val) => {
        if (val) {
          const merged = { ...DEFAULT_PREFERENCES, ...val };
          setToastTheme(merged.theme);
          setBeamTheme(merged.theme);
        }
      },
    );

    ctx.onInvalidated(() => {
      unwatchPrefs();
    });

    async function fillDetectedForm(
      form: HTMLElement,
      allFields: HTMLElement[],
    ): Promise<{ status: string; message?: string; filledCount?: number }> {
      if (inFlightForms.has(form)) {
        showToast({
          message: 'Already filling this form…',
          type: 'info',
        });
        return { status: 'busy', message: 'Already filling this form.' };
      }

      const indexedFields: IndexedField[] = [];
      allFields.forEach((el, idx) => {
        const context = getFieldContext(el);
        if (!context) return;
        indexedFields.push({
          el,
          id: `fl_${idx}`,
          context,
        });
      });

      if (indexedFields.length === 0) {
        showToast({
          message: 'No fillable form fields found on this page.',
          type: 'error',
        });
        return { status: 'no-form', message: 'No fillable form fields found on this page.' };
      }

      const signature = computeSignature(form, indexedFields);
      const lastFilledAt = recentSignatures.get(signature);
      if (lastFilledAt && Date.now() - lastFilledAt < RECENT_FILL_COOLDOWN_MS) {
        showToast({
          message: 'Form just filled — wait a moment before refilling.',
          type: 'warning',
        });
        return {
          status: 'cooldown',
          message: 'Form was just filled. Wait a moment before refilling.',
        };
      }

      inFlightForms.add(form);

      const [prefs, mailState, profilesState] = await Promise.all([
        getPreferences(),
        getMailState(),
        getProfilesState(),
      ]);

      const modeLabel =
        profilesState.activeProfile.mode === 'random'
          ? 'SmartForm random fill…'
          : `Filling (${profilesState.activeProfile.name})…`;
      setFormActiveStyle(form, modeLabel);

      const loadingToast = showToast({
        message: `Filling ${indexedFields.length} ${indexedFields.length === 1 ? 'field' : 'fields'}…`,
        type: 'loading',
      });

      try {
        const resolvedEmail = resolveActiveFillEmail(
          profilesState.activeProfile,
          mailState.address,
          prefs.autoFillTempEmail,
        );
        const emailToFill = resolvedEmail.email;

        const emailFields: IndexedField[] = [];
        const aiFields: IndexedField[] = [];

        for (const field of indexedFields) {
          if (emailToFill && field.context.isEmailField) {
            emailFields.push(field);
          } else {
            aiFields.push(field);
          }
        }

        if (aiFields.length === 0 && emailFields.length > 0) {
          let filledCount = 0;
          emailFields.forEach((field) => {
            if (setFieldValue(field.el, emailToFill)) {
              filledCount += 1;
            }
          });
          recentSignatures.set(signature, Date.now());
          showToast({
            message:
              resolvedEmail.source === 'temp_mail'
                ? `Filled ${filledCount} email ${filledCount === 1 ? 'field' : 'fields'} with temp mail`
                : `Filled ${filledCount} email ${filledCount === 1 ? 'field' : 'fields'}`,
            type: 'success',
          });
          return { status: 'done', filledCount };
        }

        const heading =
          document.title ||
          document.querySelector('h1')?.textContent?.trim() ||
          '';
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const formContext = aiFields.map((f) => ({
          id: f.id,
          ...f.context,
        }));

        const response = (await browser.runtime.sendMessage({
          action: 'process-field-data',
          signature,
          data: {
            heading,
            timezone,
            formContext,
          },
        })) as
          | {
              status?: string;
              data?: string;
              message?: string;
              retryAfterMs?: number;
            }
          | undefined;

        if (response?.status === 'busy') {
          showToast({
            message: response.message || 'Already filling this form…',
            type: 'info',
          });
          return { status: 'busy', message: response.message };
        }

        if (response?.status === 'rate_limited') {
          showToast({
            message: response.message || 'Rate limited — please wait a few seconds.',
            type: 'warning',
            duration: 4500,
          });
          return { status: 'rate_limited', message: response.message };
        }

        if (response?.status === 'error') {
          showToast({
            message: response.message || 'Could not fill this form.',
            type: 'error',
            duration: 4500,
          });
          return { status: 'error', message: response.message };
        }

        if (response?.status === 'done' && response?.data) {
          let parsedValues: Record<string, string>;
          try {
            parsedValues = parseLLMFieldPayload(response.data);
          } catch {
            showToast({
              message: 'Received malformed JSON from the AI provider. Try again or switch model.',
              type: 'error',
              duration: 4500,
            });
            return { status: 'error', message: 'Malformed JSON from AI provider.' };
          }

          let filledCount = 0;

          emailFields.forEach((field) => {
            const safeEmail = sanitizePlainText(
              emailToFill,
              INPUT_LIMITS.profileEmailMax,
              false,
            );
            if (safeEmail && setFieldValue(field.el, safeEmail)) {
              filledCount += 1;
            }
          });

          aiFields.forEach((field) => {
            const value = parsedValues[field.id];
            if (!value || typeof value !== 'string') return;
            const safeValue = sanitizePlainText(
              value,
              INPUT_LIMITS.aiOutputValueMax,
              true,
            );
            if (safeValue && setFieldValue(field.el, safeValue)) {
              filledCount += 1;
            }
          });

          recentSignatures.set(signature, Date.now());
          showToast({
            message:
              filledCount > 0
                ? `Filled ${filledCount} ${filledCount === 1 ? 'field' : 'fields'}`
                : 'No empty fields were filled',
            type: filledCount > 0 ? 'success' : 'info',
          });
          return { status: 'done', filledCount };
        }

        loadingToast.dismiss();
        return { status: 'error', message: 'Unexpected background response.' };
      } catch {
        showToast({
          message: 'Could not reach SmartForm background service.',
          type: 'error',
          duration: 4500,
        });
        return { status: 'error', message: 'Could not reach SmartForm background service.' };
      } finally {
        loadingToast.dismiss();
        inFlightForms.delete(form);
        removeFormActiveStyle(form);
      }
    }

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.action === 'get-form-fields') {
        const form = getActiveForm();
        const allFields = form ? getEditableField(form).filter(supportedField) : [];

        if (!form || allFields.length === 0) {
          if (!message.respondImmediately) {
            showToast({
              message: 'No fillable form found on this page.',
              type: 'error',
            });
          }
          sendResponse({
            status: 'no-form',
            message: 'No fillable form fields found on this page.',
          });
          return;
        }

        if (inFlightForms.has(form)) {
          sendResponse({
            status: 'busy',
            message: 'Already filling this form…',
          });
          return;
        }

        if (message.respondImmediately) {
          sendResponse({ status: 'started', fieldCount: allFields.length });
          void fillDetectedForm(form, allFields);
          return;
        }

        void fillDetectedForm(form, allFields).then((res) => {
          sendResponse(res);
        });
        return true;
      }
    });

    if (ctx.isInvalid) {
      console.warn('SmartForm: Invalid context for content script execution.');
    }
  },
});
