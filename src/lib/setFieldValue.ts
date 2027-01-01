export function setFieldValue(element: HTMLElement, value: string): boolean {
  if (element instanceof HTMLSelectElement) {
    const normalized = value.trim().toLowerCase();
    const matchedOption = Array.from(element.options).find(
      (opt) =>
        opt.value === value ||
        opt.value.trim().toLowerCase() === normalized ||
        (opt.textContent || '').trim().toLowerCase() === normalized,
    );

    if (!matchedOption) return false;

    element.value = matchedOption.value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const prototype = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');

    if (descriptor?.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  if (element.isContentEditable || element.getAttribute('role') === 'textbox') {
    element.focus();
    element.textContent = value;
    element.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        inputType: 'insertText',
        data: value,
      }),
    );
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  return false;
}
