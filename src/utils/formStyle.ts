import type { ThemeMode } from '@/lib/storage';

const BEAM_HOST_ID = '__smartform_beam_host__';

interface BeamInstance {
  host: HTMLElement;
  frame: HTMLElement;
  pill: HTMLElement;
  pillText: HTMLElement;
  resizeObserver: ResizeObserver | null;
  rafId: number | null;
  cleanupListeners: () => void;
}

const activeBeams = new WeakMap<HTMLElement, BeamInstance>();
let currentBeamTheme: ThemeMode = 'system';

export function setBeamTheme(theme: ThemeMode) {
  currentBeamTheme = theme;
}

function syncFrameTheme(frame: HTMLElement) {
  if (currentBeamTheme === 'light' || currentBeamTheme === 'dark') {
    frame.setAttribute('data-theme', currentBeamTheme);
  } else {
    frame.removeAttribute('data-theme');
  }
}

function syncBeamGeometry(
  form: HTMLElement,
  frame: HTMLElement,
  pill: HTMLElement,
) {
  if (!form.isConnected) {
    frame.style.opacity = '0';
    return;
  }

  const rect = form.getBoundingClientRect();
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    rect.bottom < 0 ||
    rect.top > window.innerHeight ||
    rect.right < 0 ||
    rect.left > window.innerWidth
  ) {
    frame.style.opacity = '0';
    return;
  }

  const pad = 5;
  const edgeMargin = 4;
  const rawLeft = Math.round(rect.left - pad);
  const rawTop = Math.round(rect.top - pad);
  const rawRight = Math.round(rect.right + pad);
  const rawBottom = Math.round(rect.bottom + pad);

  const clampedLeft = Math.max(edgeMargin, rawLeft);
  const clampedTop = Math.max(edgeMargin, rawTop);
  const clampedRight = Math.min(window.innerWidth - edgeMargin, rawRight);
  const clampedBottom = Math.min(window.innerHeight - edgeMargin, rawBottom);

  const width = Math.max(24, clampedRight - clampedLeft);
  const height = Math.max(24, clampedBottom - clampedTop);

  const computed = window.getComputedStyle(form);
  const rawRadius = parseFloat(computed.borderRadius || '0');
  const radius =
    Number.isFinite(rawRadius) && rawRadius > 0
      ? Math.min(20, Math.round(rawRadius) + 4)
      : 12;

  frame.style.opacity = '1';
  frame.style.top = `${clampedTop}px`;
  frame.style.left = `${clampedLeft}px`;
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
  frame.style.borderRadius = `${radius}px`;

  if (clampedTop < 18) {
    pill.style.top = '8px';
    pill.style.right = '10px';
  } else {
    pill.style.top = '-12px';
    pill.style.right = '12px';
  }
}

export function setFormActiveStyle(
  form: HTMLElement | HTMLFormElement,
  label = 'SmartForm filling…',
) {
  const existing = activeBeams.get(form);
  if (existing) {
    existing.pillText.textContent = label;
    syncFrameTheme(existing.frame);
    syncBeamGeometry(form, existing.frame, existing.pill);
    return;
  }

  const host = document.createElement('div');
  host.id = `${BEAM_HOST_ID}_${Math.random().toString(36).slice(2, 7)}`;
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.zIndex = '2147483646';
  host.style.pointerEvents = 'none';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
    }
    .sf-beam-frame {
      --sf-pill-bg: #ffffff;
      --sf-pill-ink: #0f172a;
      --sf-pill-border: #cbd5e1;
      --sf-pill-shadow: 0 4px 14px rgba(15, 23, 42, 0.16);
      --sf-pill-dot: #2563eb;

      position: fixed;
      pointer-events: none;
      box-sizing: border-box;
      opacity: 0;
      transition: opacity 160ms ease;
      box-shadow: 0 0 0 1px rgba(37, 99, 235, 0.28), 0 0 22px rgba(37, 99, 235, 0.18);
    }
    .sf-beam-frame[data-theme="dark"] {
      --sf-pill-bg: #0f172a;
      --sf-pill-ink: #f8fafc;
      --sf-pill-border: rgba(96, 165, 250, 0.45);
      --sf-pill-shadow: 0 4px 14px rgba(15, 23, 42, 0.38);
      --sf-pill-dot: #60a5fa;
    }
    @media (prefers-color-scheme: dark) {
      .sf-beam-frame:not([data-theme="light"]) {
        --sf-pill-bg: #0f172a;
        --sf-pill-ink: #f8fafc;
        --sf-pill-border: rgba(96, 165, 250, 0.45);
        --sf-pill-shadow: 0 4px 14px rgba(15, 23, 42, 0.38);
        --sf-pill-dot: #60a5fa;
      }
    }
    .sf-beam-ring {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      padding: 2.5px;
      overflow: hidden;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      mask-composite: exclude;
    }
    .sf-beam-ring::before {
      content: "";
      position: absolute;
      top: -60%;
      left: -60%;
      width: 220%;
      height: 220%;
      background: conic-gradient(
        from 0deg,
        rgba(37, 99, 235, 0.16) 0deg,
        rgba(37, 99, 235, 0.16) 225deg,
        #38bdf8 275deg,
        #2563eb 320deg,
        #93c5fd 350deg,
        rgba(37, 99, 235, 0.16) 360deg
      );
      animation: sf-beam-spin 1.8s linear infinite;
      will-change: transform;
    }
    .sf-beam-pill {
      position: absolute;
      top: -12px;
      right: 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--sf-pill-bg);
      color: var(--sf-pill-ink);
      border: 1px solid var(--sf-pill-border);
      box-shadow: var(--sf-pill-shadow);
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.3;
      letter-spacing: -0.01em;
      white-space: nowrap;
    }
    .sf-beam-dot {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: var(--sf-pill-dot);
      animation: sf-beam-pulse 1.2s ease-in-out infinite;
    }
    @keyframes sf-beam-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes sf-beam-pulse {
      0%, 100% { opacity: 0.45; transform: scale(0.9); }
      50% { opacity: 1; transform: scale(1.1); }
    }
    @media (prefers-reduced-motion: reduce) {
      .sf-beam-frame {
        transition: none;
      }
      .sf-beam-ring::before {
        animation: none;
        background: #2563eb;
      }
      .sf-beam-dot {
        animation: none;
        opacity: 1;
      }
    }
  `;

  const frame = document.createElement('div');
  frame.className = 'sf-beam-frame';
  syncFrameTheme(frame);

  const ring = document.createElement('div');
  ring.className = 'sf-beam-ring';

  const pill = document.createElement('div');
  pill.className = 'sf-beam-pill';

  const dot = document.createElement('span');
  dot.className = 'sf-beam-dot';

  const pillText = document.createElement('span');
  pillText.textContent = label;

  pill.appendChild(dot);
  pill.appendChild(pillText);
  frame.appendChild(ring);
  frame.appendChild(pill);
  shadow.appendChild(style);
  shadow.appendChild(frame);
  (document.documentElement || document.body).appendChild(host);

  const instance: BeamInstance = {
    host,
    frame,
    pill,
    pillText,
    resizeObserver: null,
    rafId: null,
    cleanupListeners: () => {},
  };

  const scheduleSync = () => {
    if (instance.rafId !== null) return;
    instance.rafId = window.requestAnimationFrame(() => {
      instance.rafId = null;
      syncBeamGeometry(form, frame, pill);
    });
  };

  const onViewportChange = () => scheduleSync();
  window.addEventListener('scroll', onViewportChange, { capture: true, passive: true });
  window.addEventListener('resize', onViewportChange, { passive: true });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => scheduleSync());
    ro.observe(form);
    instance.resizeObserver = ro;
  }

  instance.cleanupListeners = () => {
    window.removeEventListener('scroll', onViewportChange, true);
    window.removeEventListener('resize', onViewportChange);
  };

  activeBeams.set(form, instance);
  syncBeamGeometry(form, frame, pill);
}

export function removeFormActiveStyle(form: HTMLElement | HTMLFormElement) {
  const instance = activeBeams.get(form);
  if (!instance) return;

  activeBeams.delete(form);
  if (instance.rafId !== null) {
    window.cancelAnimationFrame(instance.rafId);
  }
  instance.resizeObserver?.disconnect();
  instance.cleanupListeners();
  instance.host.remove();
}
