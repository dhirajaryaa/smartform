export function getEditableField(form: HTMLElement | null): HTMLElement[] {
  if (!form) return [];

  const elements = form.querySelectorAll(
    'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]',
  );

  return Array.from(elements) as HTMLElement[];
}
