import { Github, Globe, Linkedin, Twitter } from 'lucide-react';

const AUTHOR_LINKS = [
  {
    href: 'https://github.com/dhirajaryaa',
    label: 'GitHub',
    icon: Github,
  },
  {
    href: 'https://www.linkedin.com/in/dhirajarya01',
    label: 'LinkedIn',
    icon: Linkedin,
  },
  {
    href: 'https://x.com/dhirajarya01',
    label: 'X',
    icon: Twitter,
  },
  {
    href: 'https://dhirajarya.xyz/',
    label: 'Website',
    icon: Globe,
  },
] as const;

function Links() {
  return (
    <nav aria-label="Developer links" className="flex items-center gap-0.5 -mr-1.5">
      {AUTHOR_LINKS.map(({ href, label, icon: Icon }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          title={label}
          className="sf-focus-ring cursor-pointer inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--sf-ink-muted)] hover:text-[var(--sf-ink)] hover:bg-[var(--sf-surface-subtle)] transition-colors"
        >
          <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}

export default Links;
