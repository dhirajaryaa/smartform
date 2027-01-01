import { PikaIcon } from '@pikaicons/react';
import {
  GithubIcon,
  GlobeIcon,
  LinkedinIcon,
  XComIcon,
} from '@pikaicons/core-free';

const AUTHOR_LINKS = [
  {
    href: 'https://github.com/dhirajaryaa/smartform',
    label: 'GitHub',
    icon: GithubIcon,
  },
  {
    href: 'https://www.linkedin.com/in/dhirajarya01',
    label: 'LinkedIn',
    icon: LinkedinIcon,
  },
  {
    href: 'https://x.com/dhirajarya01',
    label: 'X',
    icon: XComIcon,
  },
  {
    href: 'https://dhirajarya.in/',
    label: 'Website',
    icon: GlobeIcon,
  },
] as const;

function Links() {
  return (
    <nav aria-label="Developer links" className="flex items-center gap-0.5 -mr-1">
      {AUTHOR_LINKS.map(({ href, label, icon }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          title={label}
          className="t-press sf-focus-ring cursor-pointer inline-flex items-center justify-center w-8 h-8 rounded-[6px] text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-3)] transition-colors"
        >
          <PikaIcon icon={icon} size={15} strokeWidth={1.75} aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}

export default Links;
