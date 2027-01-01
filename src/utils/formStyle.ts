interface SavedFormStyles {
  outline: string;
  outlinePriority: string;
  outlineOffset: string;
  outlineOffsetPriority: string;
}

const savedStylesMap = new WeakMap<HTMLElement, SavedFormStyles>();

export function setFormActiveStyle(form: HTMLElement | HTMLFormElement) {
  if (!savedStylesMap.has(form)) {
    savedStylesMap.set(form, {
      outline: form.style.getPropertyValue('outline'),
      outlinePriority: form.style.getPropertyPriority('outline'),
      outlineOffset: form.style.getPropertyValue('outline-offset'),
      outlineOffsetPriority: form.style.getPropertyPriority('outline-offset'),
    });
  }

  // Outline highlights the active form without shifting host page layout.
  form.style.setProperty('outline', '2px solid #2563eb', 'important');
  form.style.setProperty('outline-offset', '4px', 'important');
}

export function removeFormActiveStyle(form: HTMLElement | HTMLFormElement) {
  const previous = savedStylesMap.get(form);

  if (previous) {
    if (previous.outline) {
      form.style.setProperty('outline', previous.outline, previous.outlinePriority);
    } else {
      form.style.removeProperty('outline');
    }

    if (previous.outlineOffset) {
      form.style.setProperty(
        'outline-offset',
        previous.outlineOffset,
        previous.outlineOffsetPriority,
      );
    } else {
      form.style.removeProperty('outline-offset');
    }

    savedStylesMap.delete(form);
    return;
  }

  form.style.removeProperty('outline');
  form.style.removeProperty('outline-offset');
}
