const ALLOWED_INPUT_TYPES = new Set([
  'text',
  'email',
  'tel',
  'number',
  'url',
  'date',
]);

const SENSITIVE_AUTOCOMPLETE_TOKENS = new Set([
  'current-password',
  'new-password',
  'cc-name',
  'cc-given-name',
  'cc-additional-name',
  'cc-family-name',
  'cc-number',
  'cc-exp',
  'cc-exp-month',
  'cc-exp-year',
  'cc-csc',
  'cc-type',
]);

const SENSITIVE_FIELD_PATTERN =
  /\b(password|passwd|card[-_\s]?number|cc[-_]?num|cvv|cvc|csc|security[-_\s]?code)\b/i;

function isSensitiveField(el: HTMLElement): boolean {
  const autocomplete = (el.getAttribute('autocomplete') || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (autocomplete.some((token) => SENSITIVE_AUTOCOMPLETE_TOKENS.has(token))) {
    return true;
  }

  const nameId = `${el.getAttribute('name') || ''} ${el.getAttribute('id') || ''}`;
  return SENSITIVE_FIELD_PATTERN.test(nameId);
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') {
    return false;
  }
  return el.getClientRects().length > 0;
}

export function supportedField(el: HTMLElement): boolean {
  if (!isElementVisible(el)) return false;

  if (
    (el as HTMLInputElement).disabled ||
    (el as HTMLInputElement).readOnly ||
    el.getAttribute('aria-disabled') === 'true' ||
    el.getAttribute('aria-readonly') === 'true'
  ) {
    return false;
  }

  if (isSensitiveField(el)) return false;

  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (!ALLOWED_INPUT_TYPES.has(type)) return false;
    return el.value.trim() === '';
  }

  if (el instanceof HTMLTextAreaElement) {
    return el.value.trim() === '';
  }

  if (el instanceof HTMLSelectElement) {
    // Only skip if the user/page has already selected a non-default option.
    if (el.selectedIndex > 0 && el.value.trim() !== '') {
      return false;
    }
    return el.options.length > 0;
  }

  if (el.isContentEditable || el.getAttribute('role') === 'textbox') {
    return (el.textContent || '').trim() === '';
  }

  return false;
}
