import { browser } from '#imports';
import { supportedField } from '@/utils/getSupportedField';
import { getActiveForm } from '@/lib/getActiveForm';
import { removeFormActiveStyle, setFormActiveStyle } from '@/utils/formStyle';
import { getEditableField } from '@/utils/getEditableField';
import { getFieldContext } from '@/utils/getFieldContext';
import { setFieldValue } from '@/lib/setFieldValue';
import { showToast } from './toast';

interface IndexedField {
  el: HTMLElement;
  id: string;
}

function parseFieldPayload(raw: string): Record<string, unknown> {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(trimmed) as Record<string, unknown>;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main(ctx) {
    const heading = document.title || document.querySelector('h1')?.textContent;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    async function fillDetectedForm(
      form: HTMLFormElement,
      allFields: HTMLElement[],
    ) {
      const fieldContext: IndexedField[] = [];
      const formContext = allFields
        .map((el, idx) => {
          const context = getFieldContext(el);
          if (!context) return null;
          const id = `fl_${idx}`;
          fieldContext.push({ el, id });
          return { ...context, id };
        })
        .filter(Boolean);

      if (formContext.length === 0) {
        showToast({
          message: 'No fillable form fields found on this page.',
          type: 'error',
        });
        return;
      }

      setFormActiveStyle(form);
      const loadingToast = showToast({
        message: `Filling ${formContext.length} ${formContext.length === 1 ? 'field' : 'fields'}…`,
        type: 'loading',
      });

      try {
        const response = await browser.runtime.sendMessage({
          action: 'process-field-data',
          data: { heading, timezone, formContext },
        });

        if (response?.status === 'error') {
          showToast({
            message: response.message || 'Could not fill this form.',
            type: 'error',
            duration: 4200,
          });
          return;
        }

        if (response?.status === 'done' && response?.data) {
          let parsedValues: Record<string, unknown>;
          try {
            parsedValues = parseFieldPayload(response.data);
          } catch {
            showToast({
              message: 'Received an unexpected response from the AI provider.',
              type: 'error',
              duration: 4200,
            });
            return;
          }

          let filledCount = 0;
          fieldContext.forEach((field) => {
            const value = parsedValues[field.id];
            if (!value || typeof value !== 'string') return;
            setFieldValue(
              field.el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
              value,
            );
            filledCount += 1;
          });

          showToast({
            message:
              filledCount > 0
                ? `Filled ${filledCount} ${filledCount === 1 ? 'field' : 'fields'}`
                : 'No empty fields were filled',
            type: filledCount > 0 ? 'success' : 'info',
          });
          return;
        }

        loadingToast.dismiss();
      } catch {
        showToast({
          message: 'Could not reach SmartForm background service.',
          type: 'error',
          duration: 4200,
        });
      } finally {
        removeFormActiveStyle(form);
      }
    }

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.action !== 'get-form-fields') return;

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

      if (message.respondImmediately) {
        sendResponse({ status: 'started', fieldCount: allFields.length });
        void fillDetectedForm(form, allFields);
        return;
      }

      void fillDetectedForm(form, allFields).then(() => {
        sendResponse({ status: 'done' });
      });
      return true;
    });

    if (ctx.isInvalid) {
      console.warn('SmartForm: Invalid context for content script execution.');
    }
  },
});
