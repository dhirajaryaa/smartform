type ToastType = 'success' | 'error' | 'info' | 'loading';

interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number;
}

export interface ToastHandle {
  dismiss: () => void;
}

const HOST_ID = '__smartform_toast_host__';

let activeToast: HTMLElement | null = null;
let activeHideTimer: number | null = null;

function ensureToastStack(): HTMLElement {
  const existingHost = document.getElementById(HOST_ID);
  if (existingHost?.shadowRoot) {
    const existingStack = existingHost.shadowRoot.getElementById('sf-toast-stack');
    if (existingStack) return existingStack;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.top = '16px';
  host.style.left = '50%';
  host.style.transform = 'translateX(-50%)';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';
  host.style.maxWidth = 'calc(100vw - 24px)';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
    }
    #sf-toast-stack {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .sf-toast {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 9px;
      max-width: min(360px, calc(100vw - 24px));
      padding: 9px 13px;
      border-radius: 10px;
      background: #111827;
      color: #f9fafb;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
      font-size: 13px;
      font-weight: 500;
      line-height: 1.4;
      opacity: 0;
      transform: translateY(-6px);
      transition: opacity 160ms ease, transform 160ms ease;
    }
    .sf-toast[data-visible="true"] {
      opacity: 1;
      transform: translateY(0);
    }
    .sf-toast-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 16px;
      height: 16px;
    }
    .sf-toast-icon[data-type="success"] { color: #4ade80; }
    .sf-toast-icon[data-type="error"] { color: #f87171; }
    .sf-toast-icon[data-type="info"],
    .sf-toast-icon[data-type="loading"] { color: #60a5fa; }
    .sf-spin {
      animation: sf-rotate 850ms linear infinite;
    }
    @keyframes sf-rotate {
      to { transform: rotate(360deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .sf-toast {
        transition: none;
        transform: none;
      }
      .sf-spin {
        animation: none;
      }
    }
  `;

  const stack = document.createElement('div');
  stack.id = 'sf-toast-stack';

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

function dismissCurrentToast() {
  if (activeHideTimer !== null) {
    window.clearTimeout(activeHideTimer);
    activeHideTimer = null;
  }
  if (!activeToast) return;

  const toastToRemove = activeToast;
  activeToast = null;
  toastToRemove.setAttribute('data-visible', 'false');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.setTimeout(() => toastToRemove.remove(), reducedMotion ? 0 : 170);
}

export function showToast({
  message,
  type = 'info',
  duration = type === 'loading' ? 0 : 3200,
}: ToastOptions): ToastHandle {
  const stack = ensureToastStack();
  dismissCurrentToast();

  const toast = document.createElement('div');
  toast.className = 'sf-toast';
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

  const iconWrap = document.createElement('span');
  iconWrap.className = 'sf-toast-icon';
  iconWrap.setAttribute('data-type', type);
  iconWrap.appendChild(createIconSvg(type));

  const label = document.createElement('span');
  label.textContent = message;

  toast.appendChild(iconWrap);
  toast.appendChild(label);
  stack.appendChild(toast);
  activeToast = toast;

  requestAnimationFrame(() => {
    toast.setAttribute('data-visible', 'true');
  });

  if (duration > 0) {
    activeHideTimer = window.setTimeout(() => {
      if (activeToast === toast) {
        dismissCurrentToast();
      }
    }, duration);
  }

  return {
    dismiss: () => {
      if (activeToast === toast) {
        dismissCurrentToast();
      }
    },
  };
}
