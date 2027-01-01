export interface FieldContext {
  label: string;
  options?: string[];
  type: string;
  isEmailField?: boolean;
}

function escapeSelectorId(id: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(id);
  }
  return id.replace(/([ #;?%&,.+*~':"!^$[\]()=>|/@])/g, '\\$1');
}

function isEmailElement(el: HTMLElement, label: string): boolean {
  if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'email') {
    return true;
  }
  const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase();
  if (autocomplete.includes('email')) return true;

  const meta = `${label} ${el.getAttribute('name') || ''} ${el.getAttribute('id') || ''} ${
    el.getAttribute('placeholder') || ''
  }`;
  return /\b(e[-_\s]?mail|email\s*address)\b/i.test(meta);
}

export function getFieldContext(el: HTMLElement): FieldContext | null {
  if (!el) return null;

  if (el instanceof HTMLInputElement && el.type === 'hidden') {
    return null;
  }

  let type: string;

  if (el instanceof HTMLInputElement) {
    type = el.type || 'text';
  } else if (el instanceof HTMLTextAreaElement) {
    type = 'textarea';
  } else if (el instanceof HTMLSelectElement) {
    type = 'select';
  } else if (el.isContentEditable || el.getAttribute('role') === 'textbox') {
    type = 'textarea';
  } else {
    return null;
  }

  let label = '';

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel?.trim()) {
    label = ariaLabel.trim();
  }

  if (!label) {
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      for (const id of labelledBy.split(/\s+/)) {
        if (!id) continue;
        const refEl = document.getElementById(id);
        const text = refEl?.textContent?.trim();
        if (text) {
          label = text.replace(/\*$/, '').trim();
          break;
        }
      }
    }
  }

  if (!label && el.id) {
    const labelEl = document.querySelector(`label[for="${escapeSelectorId(el.id)}"]`);
    if (labelEl?.textContent?.trim()) {
      label = labelEl.textContent.trim();
    }
  }

  if (!label) {
    const wrapped = el.closest('label');
    if (wrapped?.textContent?.trim()) {
      label = wrapped.textContent.trim();
    }
  }

  if (!label) {
    const fieldset = el.closest('fieldset');
    const legend = fieldset?.querySelector('legend');
    if (legend?.textContent?.trim()) {
      label = legend.textContent.trim();
    }
  }

  if (!label) {
    label = detectParentLabel(el);
  }

  if (!label && 'placeholder' in el) {
    label = (el as HTMLInputElement | HTMLTextAreaElement).placeholder || '';
  }

  if (!label) {
    label = el.getAttribute('name') || el.id || '';
  }

  label = label.replace(/\*$/, '').trim();

  let options: string[] | undefined;
  if (el instanceof HTMLSelectElement) {
    options = Array.from(el.options)
      .map((option) => option.textContent?.trim() || '')
      .filter(Boolean);
  }

  const isEmailField = isEmailElement(el, label);

  return {
    label,
    type,
    ...(options && { options }),
    ...(isEmailField && { isEmailField: true }),
  };
}

function detectParentLabel(el: HTMLElement): string {
  let parent: HTMLElement | null = el.parentElement;
  let depth = 0;
  const MAX_DEPTH = 6;

  while (parent && depth < MAX_DEPTH) {
    if (parent.getAttribute('role') === 'listitem') {
      const heading = parent.querySelector('[role="heading"]');
      if (heading?.textContent?.trim()) {
        return heading.textContent.replace(/\*$/, '').trim();
      }
    }

    parent = parent.parentElement;
    depth += 1;
  }

  return '';
}
