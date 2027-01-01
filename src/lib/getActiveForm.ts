import { getEditableField } from '@/utils/getEditableField';
import { supportedField } from '@/utils/getSupportedField';

function countFillableFields(container: HTMLElement | null): number {
  if (!container) return 0;
  return getEditableField(container).filter(supportedField).length;
}

/**
 * Resolve the whole active form on the page:
 * 1. Prefer the form/role="form" containing the focused element if it has fillable fields.
 * 2. Otherwise pick the form/role="form" on the page with the most fillable fields.
 * 3. Fall back to <main> or document.body for form-less SPAs when fillable fields exist.
 */
export function getActiveForm(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null;
  const focusedForm = (active?.closest('form') ||
    active?.closest('[role="form"]')) as HTMLElement | null;

  if (focusedForm && countFillableFields(focusedForm) > 0) {
    return focusedForm;
  }

  const candidateForms = Array.from(
    document.querySelectorAll('form, [role="form"]'),
  ) as HTMLElement[];

  let bestForm: HTMLElement | null = null;
  let bestCount = 0;

  for (const form of candidateForms) {
    const count = countFillableFields(form);
    if (count > bestCount) {
      bestCount = count;
      bestForm = form;
    }
  }

  if (bestForm) {
    return bestForm;
  }

  const mainEl = document.querySelector('main') as HTMLElement | null;
  if (mainEl && countFillableFields(mainEl) > 0) {
    return mainEl;
  }

  if (document.body && countFillableFields(document.body) > 0) {
    return document.body;
  }

  return null;
}
