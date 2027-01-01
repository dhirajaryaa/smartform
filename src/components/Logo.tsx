import { useId } from 'react';

interface LogoProps {
  size?: number;
  className?: string;
  decorative?: boolean;
}

/**
 * Tactile 3D SmartForm brand mark built to stay crisp on both light and dark surfaces.
 */
function Logo({ size = 32, className = '', decorative = false }: LogoProps) {
  const uid = useId().replace(/:/g, '');
  const ids = {
    rim: `${uid}-rim`,
    body: `${uid}-body`,
    sheen: `${uid}-sheen`,
    base: `${uid}-base`,
    field: `${uid}-field`,
    lip: `${uid}-lip`,
    caret: `${uid}-caret`,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'SmartForm logo'}
      aria-hidden={decorative || undefined}
    >
      <defs>
        <linearGradient id={ids.rim} x1="64" y1="8" x2="64" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DBEAFE" />
          <stop offset="32%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
        <linearGradient id={ids.body} x1="64" y1="10" x2="64" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={ids.sheen} x1="64" y1="10" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF6FF" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#EFF6FF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={ids.base} x1="64" y1="96" x2="64" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#172554" />
          <stop offset="100%" stopColor="#090F24" />
        </linearGradient>
        <linearGradient id={ids.field} x1="64" y1="42" x2="64" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EAF1FE" />
        </linearGradient>
        <linearGradient id={ids.lip} x1="64" y1="70" x2="64" y2="81" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id={ids.caret} x1="76" y1="50" x2="76" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      <rect x="8" y="12" width="112" height="112" rx="25" fill="#090D16" fillOpacity="0.16" />
      <rect x="8" y="10" width="112" height="112" rx="24" fill="#090D16" fillOpacity="0.18" />
      <rect x="8" y="12" width="112" height="108" rx="24" fill={`url(#${ids.base})`} />
      <rect x="8" y="8" width="112" height="108" rx="24" fill={`url(#${ids.rim})`} />
      <rect x="10" y="10" width="108" height="104" rx="22" fill={`url(#${ids.body})`} />
      <rect x="10.5" y="10.5" width="107" height="103" rx="21.5" stroke={`url(#${ids.sheen})`} strokeWidth="1" />

      <rect x="24" y="24" width="32" height="8" rx="4" fill="#DBEAFE" fillOpacity="0.92" />

      <rect x="24" y="45" width="80" height="40" rx="11" fill="#090F24" fillOpacity="0.30" />
      <rect x="24" y="43" width="80" height="40" rx="10" fill="#0F172A" fillOpacity="0.28" />

      <rect x="24" y="45" width="80" height="36" rx="10" fill={`url(#${ids.lip})`} />
      <rect x="24" y="42" width="80" height="36" rx="10" fill={`url(#${ids.field})`} />
      <rect x="24.5" y="42.5" width="79" height="35" rx="9.5" stroke="#FFFFFF" strokeWidth="1" />

      <rect x="32" y="56" width="32" height="8" rx="4" fill="#0F172A" />
      <rect x="72" y="50" width="8" height="20" rx="4" fill={`url(#${ids.caret})`} />

      <rect x="24" y="88" width="80" height="16" rx="6" fill="#0F172A" fillOpacity="0.60" />
      <path d="M29 88.75 H99" stroke="#060A17" strokeOpacity="0.52" strokeWidth="1" strokeLinecap="round" />
      <path d="M29 103.25 H99" stroke="#93C5FD" strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

export default Logo;
