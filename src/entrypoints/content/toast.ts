import type { ThemeMode } from '@/lib/storage';

export type ToastType = 'success' | 'error' | 'info' | 'loading' | 'warning';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number;
}

export interface ToastHandle {
  dismiss: () => void;
}

interface ActiveToastEntry {
  key: string;
  el: HTMLElement;
  timerId: number | null;
  dismiss: () => void;
}

const HOST_ID = '__smartform_toast_host__';
const MAX_TOAST_STACK = 3;

const activeStack: ActiveToastEntry[] = [];
let currentThemeMode: ThemeMode = 'system';

function syncStackTheme(stack: HTMLElement) {
  if (currentThemeMode === 'light' || currentThemeMode === 'dark') {
    stack.setAttribute('data-theme', currentThemeMode);
  } else {
    stack.removeAttribute('data-theme');
  }
}

export function setToastTheme(theme: ThemeMode) {
  currentThemeMode = theme;
  const existingHost = document.getElementById(HOST_ID);
  const stack = existingHost?.shadowRoot?.getElementById('sf-toast-stack');
  if (stack) {
    syncStackTheme(stack);
  }
}

function ensureToastStack(): HTMLElement {
  const existingHost = document.getElementById(HOST_ID);
  if (existingHost?.shadowRoot) {
    const existingStack = existingHost.shadowRoot.getElementById('sf-toast-stack');
    if (existingStack) {
      syncStackTheme(existingStack);
      return existingStack;
    }
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.top = '20px';
  host.style.left = '50%';
  host.style.transform = 'translateX(-50%)';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';
  host.style.maxWidth = 'calc(100vw - 32px)';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
    }
    #sf-toast-stack {
      --sf-t-bg: #ffffff;
      --sf-t-ink: #0f172a;
      --sf-t-border: #cbd5e1;
      --sf-t-shadow:
        0 0 0 1px rgba(15, 23, 42, 0.04),
        0 1px 1px -0.5px rgba(15, 23, 42, 0.04),
        0 3px 3px -1.5px rgba(15, 23, 42, 0.04),
        0 12px 24px -8px rgba(15, 23, 42, 0.12);
      --sf-t-close: rgba(15, 23, 42, 0.55);
      --sf-t-close-hover-bg: rgba(15, 23, 42, 0.08);
      --sf-t-close-hover-ink: #0f172a;
      --sf-t-success: #15803d;
      --sf-t-error: #b91c1c;
      --sf-t-warning: #b45309;
      --sf-t-info: #2563eb;

      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      font-family: "Roboto Variable", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    #sf-toast-stack[data-theme="dark"] {
      --sf-t-bg: #111827;
      --sf-t-ink: #f8fafc;
      --sf-t-border: rgba(255, 255, 255, 0.14);
      --sf-t-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.04),
        0 12px 28px rgba(2, 6, 23, 0.42);
      --sf-t-close: rgba(248, 250, 252, 0.6);
      --sf-t-close-hover-bg: rgba(255, 255, 255, 0.1);
      --sf-t-close-hover-ink: #ffffff;
      --sf-t-success: #4ade80;
      --sf-t-error: #f87171;
      --sf-t-warning: #fbbf24;
      --sf-t-info: #60a5fa;
    }
    @media (prefers-color-scheme: dark) {
      #sf-toast-stack:not([data-theme="light"]) {
        --sf-t-bg: #111827;
        --sf-t-ink: #f8fafc;
        --sf-t-border: rgba(255, 255, 255, 0.14);
        --sf-t-shadow:
          0 0 0 1px rgba(255, 255, 255, 0.04),
          0 12px 28px rgba(2, 6, 23, 0.42);
        --sf-t-close: rgba(248, 250, 252, 0.6);
        --sf-t-close-hover-bg: rgba(255, 255, 255, 0.1);
        --sf-t-close-hover-ink: #ffffff;
        --sf-t-success: #4ade80;
        --sf-t-error: #f87171;
        --sf-t-warning: #fbbf24;
        --sf-t-info: #60a5fa;
      }
    }
    .sf-toast {
      position: relative;
      overflow: hidden;
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 240px;
      max-width: min(420px, calc(100vw - 32px));
      padding: 12px 14px 13px;
      border-radius: 12px;
      background: var(--sf-t-bg);
      color: var(--sf-t-ink);
      border: 1px solid var(--sf-t-border);
      box-shadow: var(--sf-t-shadow);
      font-size: 13px;
      font-weight: 500;
      letter-spacing: -0.005em;
      line-height: 1.45;
      opacity: 0;
      transform: translateY(-8px) scale(0.98);
      transition: opacity 160ms ease, transform 160ms ease;
    }
    .sf-toast[data-visible="true"] {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    .sf-toast[data-type="warning"] {
      border-color: color-mix(in srgb, var(--sf-t-warning) 45%, transparent);
    }
    .sf-toast[data-type="error"] {
      border-color: color-mix(in srgb, var(--sf-t-error) 45%, transparent);
    }
    .sf-toast[data-type="success"] {
      border-color: color-mix(in srgb, var(--sf-t-success) 40%, transparent);
    }
    .sf-toast-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 16px;
      height: 16px;
    }
    .sf-toast-icon[data-type="success"] { color: var(--sf-t-success); }
    .sf-toast-icon[data-type="error"] { color: var(--sf-t-error); }
    .sf-toast-icon[data-type="warning"] { color: var(--sf-t-warning); }
    .sf-toast-icon[data-type="info"],
    .sf-toast-icon[data-type="loading"] { color: var(--sf-t-info); }
    .sf-toast-text {
      flex: 1;
      min-width: 0;
      word-break: break-word;
    }
    .sf-toast-close {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--sf-t-close);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      flex-shrink: 0;
      padding: 0;
      transition: background-color 140ms ease, color 140ms ease;
    }
    .sf-toast-close:hover {
      background: var(--sf-t-close-hover-bg);
      color: var(--sf-t-close-hover-ink);
    }
    .sf-toast-close:focus-visible {
      outline: 2px solid var(--sf-t-info);
      outline-offset: 1px;
    }
    .sf-toast-progress {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background: currentColor;
      opacity: 0.45;
      transform-origin: left center;
      animation: sf-toast-drain var(--sf-duration, 3200ms) linear forwards;
    }
    .sf-toast[data-type="success"] .sf-toast-progress { color: var(--sf-t-success); }
    .sf-toast[data-type="error"] .sf-toast-progress { color: var(--sf-t-error); }
    .sf-toast[data-type="warning"] .sf-toast-progress { color: var(--sf-t-warning); }
    .sf-toast[data-type="info"] .sf-toast-progress { color: var(--sf-t-info); }
    .sf-spin {
      animation: sf-rotate 850ms linear infinite;
    }
    @keyframes sf-rotate {
      to { transform: rotate(360deg); }
    }
    @keyframes sf-toast-drain {
      from { transform: scaleX(1); }
      to { transform: scaleX(0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .sf-toast {
        transition: none;
        transform: none;
      }
      .sf-spin,
      .sf-toast-progress {
        animation: none;
      }
      .sf-toast-progress {
        display: none;
      }
    }
  `;

  const stack = document.createElement('div');
  stack.id = 'sf-toast-stack';
  syncStackTheme(stack);

  shadow.appendChild(style);
  shadow.appendChild(stack);
  (document.documentElement || document.body).appendChild(host);

  return stack;
}

function createIconSvg(type: ToastType): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  if (type === 'loading') {
    svg.classList.add('sf-spin');
    const track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', '8');
    track.setAttribute('cy', '8');
    track.setAttribute('r', '5.75');
    track.setAttribute('stroke', 'currentColor');
    track.setAttribute('stroke-opacity', '0.28');
    track.setAttribute('stroke-width', '1.75');

    const arc = document.createElementNS(ns, 'path');
    arc.setAttribute('d', 'M8 2.25A5.75 5.75 0 0 1 13.75 8');
    arc.setAttribute('stroke', 'currentColor');
    arc.setAttribute('stroke-width', '1.75');
    arc.setAttribute('stroke-linecap', 'round');

    svg.appendChild(track);
    svg.appendChild(arc);
    return svg;
  }

  if (type === 'success') {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '8');
    circle.setAttribute('cy', '8');
    circle.setAttribute('r', '6');
    circle.setAttribute('stroke', 'currentColor');
    circle.setAttribute('stroke-width', '1.5');

    const check = document.createElementNS(ns, 'path');
    check.setAttribute('d', 'M5.5 8.2 7.2 9.9 10.7 6.3');
    check.setAttribute('stroke', 'currentColor');
    check.setAttribute('stroke-width', '1.6');
    check.setAttribute('stroke-linecap', 'round');
    check.setAttribute('stroke-linejoin', 'round');

    svg.appendChild(circle);
    svg.appendChild(check);
    return svg;
  }

  if (type === 'warning') {
    const tri = document.createElementNS(ns, 'path');
    tri.setAttribute('d', 'M8 2.3 14 13H2L8 2.3Z');
    tri.setAttribute('stroke', 'currentColor');
    tri.setAttribute('stroke-width', '1.5');
    tri.setAttribute('stroke-linejoin', 'round');

    const mark = document.createElementNS(ns, 'path');
    mark.setAttribute('d', 'M8 6.1v3.2M8 11.2h.01');
    mark.setAttribute('stroke', 'currentColor');
    mark.setAttribute('stroke-width', '1.6');
    mark.setAttribute('stroke-linecap', 'round');

    svg.appendChild(tri);
    svg.appendChild(mark);
    return svg;
  }

  if (type === 'error') {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '8');
    circle.setAttribute('cy', '8');
    circle.setAttribute('r', '6');
    circle.setAttribute('stroke', 'currentColor');
    circle.setAttribute('stroke-width', '1.5');

    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', 'M8 5.1v3.4M8 10.9h.01');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1.7');
    line.setAttribute('stroke-linecap', 'round');

    svg.appendChild(circle);
    svg.appendChild(line);
    return svg;
  }

  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '8');
  circle.setAttribute('cy', '8');
  circle.setAttribute('r', '6');
  circle.setAttribute('stroke', 'currentColor');
  circle.setAttribute('stroke-width', '1.5');

  const dot = document.createElementNS(ns, 'path');
  dot.setAttribute('d', 'M8 7.5v3.2M8 5.2h.01');
  dot.setAttribute('stroke', 'currentColor');
  dot.setAttribute('stroke-width', '1.7');
  dot.setAttribute('stroke-linecap', 'round');

  svg.appendChild(circle);
  svg.appendChild(dot);
  return svg;
}

function createCloseSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M3.5 3.5 10.5 10.5M10.5 3.5 3.5 10.5');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.5');
  path.setAttribute('stroke-linecap', 'round');
  svg.appendChild(path);
  return svg;
}

function removeEntry(entry: ActiveToastEntry) {
  const index = activeStack.indexOf(entry);
  if (index === -1) return;
  activeStack.splice(index, 1);

  if (entry.timerId !== null) {
    window.clearTimeout(entry.timerId);
    entry.timerId = null;
  }

  entry.el.setAttribute('data-visible', 'false');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.setTimeout(() => entry.el.remove(), reducedMotion ? 0 : 170);
}

export function showToast({
  message,
  type = 'info',
  duration = type === 'loading' ? 0 : 3500,
}: ToastOptions): ToastHandle {
  const stack = ensureToastStack();
  const key = `${type}:${message}`;

  const duplicate = activeStack.find((entry) => entry.key === key);
  if (duplicate) {
    if (duplicate.timerId !== null) {
      window.clearTimeout(duplicate.timerId);
      duplicate.timerId = null;
    }
    if (duration > 0) {
      duplicate.timerId = window.setTimeout(() => duplicate.dismiss(), duration);
    }
    return { dismiss: duplicate.dismiss };
  }

  if (type !== 'loading') {
    for (let i = activeStack.length - 1; i >= 0; i -= 1) {
      if (activeStack[i].key.startsWith('loading:')) {
        activeStack[i].dismiss();
      }
    }
  }

  while (activeStack.length >= MAX_TOAST_STACK) {
    activeStack[0].dismiss();
  }

  const toast = document.createElement('div');
  toast.className = 'sf-toast';
  toast.setAttribute('data-type', type);
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

  const iconWrap = document.createElement('span');
  iconWrap.className = 'sf-toast-icon';
  iconWrap.setAttribute('data-type', type);
  iconWrap.appendChild(createIconSvg(type));

  const label = document.createElement('span');
  label.className = 'sf-toast-text';
  label.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'sf-toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.appendChild(createCloseSvg());

  toast.appendChild(iconWrap);
  toast.appendChild(label);
  toast.appendChild(closeBtn);

  if (duration > 0) {
    const progress = document.createElement('div');
    progress.className = 'sf-toast-progress';
    progress.style.setProperty('--sf-duration', `${duration}ms`);
    toast.appendChild(progress);
  }

  stack.appendChild(toast);

  const entry: ActiveToastEntry = {
    key,
    el: toast,
    timerId: null,
    dismiss: () => removeEntry(entry),
  };

  closeBtn.addEventListener('click', entry.dismiss);
  activeStack.push(entry);

  requestAnimationFrame(() => {
    toast.setAttribute('data-visible', 'true');
  });

  if (duration > 0) {
    entry.timerId = window.setTimeout(() => {
      entry.dismiss();
    }, duration);
  }

  return {
    dismiss: entry.dismiss,
  };
}
