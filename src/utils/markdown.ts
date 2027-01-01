export type MarkdownInlineToken =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; label: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; inlines: MarkdownInlineToken[] }
  | { type: 'paragraph'; inlines: MarkdownInlineToken[] }
  | { type: 'list'; ordered: boolean; items: MarkdownInlineToken[][] }
  | { type: 'blockquote'; inlines: MarkdownInlineToken[] }
  | { type: 'codeblock'; text: string }
  | { type: 'hr' };

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

export function sanitizeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatDisplayUrl(href: string, maxLen = 46): string {
  try {
    const parsed = new URL(href);
    const short = `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search ? '?…' : ''}`;
    if (short.length <= maxLen) return short;
    return `${short.slice(0, maxLen - 1)}…`;
  } catch {
    return href.length <= maxLen ? href : `${href.slice(0, maxLen - 1)}…`;
  }
}

/**
 * Convert untrusted email HTML into clean, readable Markdown without executing or rendering HTML.
 */
export function htmlToSafeMarkdown(html: string): string {
  if (!html || !html.trim()) return '';

  let md = html
    // Remove invisible/dangerous sections completely
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, ' ')
    // Preserve links before stripping tags
    .replace(
      /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi,
      (_match, dUrl, sUrl, uUrl, inner) => {
        const href = sanitizeHttpUrl(decodeHtmlEntities(dUrl || sUrl || uUrl || ''));
        const label = decodeHtmlEntities(inner.replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim();
        if (!href) return label;
        const cleanLabel = label || formatDisplayUrl(href);
        return ` [${cleanLabel}](${href}) `;
      },
    )
    // Headings
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n# $1\n\n')
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n')
    .replace(/<h[3-6]\b[^>]*>([\s\S]*?)<\/h[3-6]>/gi, '\n\n### $1\n\n')
    // Horizontal rules & breaks
    .replace(/<hr\b[^>]*>/gi, '\n\n---\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    // Preformatted & inline code
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, '\n\n```\n$1\n```\n\n')
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, ' `$1` ')
    // Bold & italic
    .replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
    .replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*')
    // Blockquotes & lists
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n\n> $1\n\n')
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    // Paragraphs / containers
    .replace(/<\/(?:p|div|tr|section|article|table|ul|ol)\b[^>]*>/gi, '\n\n')
    .replace(/<(?:td|th)\b[^>]*>/gi, ' ')
    // Drop remaining tags (including images/tracking pixels)
    .replace(/<[^>]+>/g, '');

  md = decodeHtmlEntities(md)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return md;
}

const INLINE_TOKEN_RE =
  /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|(https?:\/\/[^\s<>"')\]]+))/gi;

export function parseInlineMarkdown(line: string): MarkdownInlineToken[] {
  const tokens: MarkdownInlineToken[] = [];
  let cursor = 0;

  for (const match of line.matchAll(INLINE_TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > cursor) {
      tokens.push({ type: 'text', text: line.slice(cursor, idx) });
    }

    if (match[2] && match[3]) {
      const safeHref = sanitizeHttpUrl(match[3]);
      if (safeHref) {
        tokens.push({ type: 'link', label: match[2], href: safeHref });
      } else {
        tokens.push({ type: 'text', text: match[0] });
      }
    } else if (match[4]) {
      tokens.push({ type: 'code', text: match[4] });
    } else if (match[5]) {
      tokens.push({ type: 'bold', text: match[5] });
    } else if (match[6]) {
      tokens.push({ type: 'italic', text: match[6] });
    } else if (match[7]) {
      const safeHref = sanitizeHttpUrl(match[7]);
      if (safeHref) {
        tokens.push({
          type: 'link',
          label: formatDisplayUrl(safeHref),
          href: safeHref,
        });
      } else {
        tokens.push({ type: 'text', text: match[0] });
      }
    }

    cursor = idx + match[0].length;
  }

  if (cursor < line.length) {
    tokens.push({ type: 'text', text: line.slice(cursor) });
  }

  return tokens.length > 0 ? tokens : [{ type: 'text', text: line }];
}

export function parseSafeMarkdown(markdown: string): MarkdownBlock[] {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'codeblock', text: codeLines.join('\n').trim() });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        type: 'heading',
        level,
        inlines: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        inlines: parseInlineMarkdown(quoteLines.join(' ').trim()),
      });
      continue;
    }

    // Unordered or ordered list
    const isUl = /^[-*•]\s+/.test(trimmed);
    const isOl = /^\d+[.)]\s+/.test(trimmed);
    if (isUl || isOl) {
      const ordered = isOl;
      const items: MarkdownInlineToken[][] = [];
      while (i < lines.length) {
        const lineTrim = lines[i].trim();
        const match = ordered
          ? lineTrim.match(/^\d+[.)]\s+(.+)$/)
          : lineTrim.match(/^[-*•]\s+(.+)$/);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1].trim()));
        i += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const lineTrim = lines[i].trim();
      if (
        !lineTrim ||
        lineTrim.startsWith('```') ||
        /^#{1,3}\s+/.test(lineTrim) ||
        lineTrim.startsWith('>') ||
        /^[-*•]\s+/.test(lineTrim) ||
        /^\d+[.)]\s+/.test(lineTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(lineTrim)
      ) {
        break;
      }
      paraLines.push(lineTrim);
      i += 1;
    }

    if (paraLines.length > 0) {
      blocks.push({
        type: 'paragraph',
        inlines: parseInlineMarkdown(paraLines.join(' ')),
      });
    }
  }

  return blocks;
}

function appendInlineTokensToDom(
  parent: HTMLElement,
  tokens: MarkdownInlineToken[],
) {
  for (const token of tokens) {
    if (token.type === 'text') {
      parent.appendChild(document.createTextNode(token.text));
    } else if (token.type === 'bold') {
      const el = document.createElement('strong');
      el.textContent = token.text;
      parent.appendChild(el);
    } else if (token.type === 'italic') {
      const el = document.createElement('em');
      el.textContent = token.text;
      parent.appendChild(el);
    } else if (token.type === 'code') {
      const el = document.createElement('code');
      el.className = 'sf-md-inline-code';
      el.textContent = token.text;
      parent.appendChild(el);
    } else if (token.type === 'link') {
      const a = document.createElement('a');
      a.className = 'sf-md-link';
      a.href = token.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = token.href;
      a.textContent = token.label;
      parent.appendChild(a);
    }
  }
}

/**
 * Safely render Markdown blocks into DOM nodes (Shadow DOM compatible, zero innerHTML).
 */
export function renderSafeMarkdownToDom(markdown: string): HTMLElement {
  const root = document.createElement('div');
  root.className = 'sf-md-root';

  const blocks = parseSafeMarkdown(markdown);
  if (blocks.length === 0) {
    const p = document.createElement('p');
    p.className = 'sf-md-p';
    p.textContent = '(Empty message)';
    root.appendChild(p);
    return root;
  }

  for (const block of blocks) {
    if (block.type === 'heading') {
      const tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
      const el = document.createElement(tag);
      el.className = `sf-md-h sf-md-h${block.level}`;
      appendInlineTokensToDom(el, block.inlines);
      root.appendChild(el);
    } else if (block.type === 'paragraph') {
      const p = document.createElement('p');
      p.className = 'sf-md-p';
      appendInlineTokensToDom(p, block.inlines);
      root.appendChild(p);
    } else if (block.type === 'blockquote') {
      const q = document.createElement('blockquote');
      q.className = 'sf-md-quote';
      appendInlineTokensToDom(q, block.inlines);
      root.appendChild(q);
    } else if (block.type === 'list') {
      const list = document.createElement(block.ordered ? 'ol' : 'ul');
      list.className = 'sf-md-list';
      for (const itemInlines of block.items) {
        const li = document.createElement('li');
        appendInlineTokensToDom(li, itemInlines);
        list.appendChild(li);
      }
      root.appendChild(list);
    } else if (block.type === 'codeblock') {
      const pre = document.createElement('pre');
      pre.className = 'sf-md-pre';
      pre.textContent = block.text;
      root.appendChild(pre);
    } else if (block.type === 'hr') {
      const hr = document.createElement('hr');
      hr.className = 'sf-md-hr';
      root.appendChild(hr);
    }
  }

  return root;
}

/**
 * Convert raw email text or HTML to sanitized plain text for snippets.
 */
export function toSafePlainText(
  text?: string | null,
  html?: string | null,
): string {
  if (typeof text === 'string' && text.trim().length > 0) {
    return text.replace(/\r\n/g, '\n').trim();
  }

  if (typeof html !== 'string' || html.trim().length === 0) {
    return '';
  }

  const stripped = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(stripped)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Build clean safe Markdown from an email's text & HTML parts for readable rendering.
 */
export function toSafeEmailMarkdown(
  text?: string | null,
  html?: string | null,
): string {
  const safeHtmlMd =
    typeof html === 'string' && html.trim().length > 0
      ? htmlToSafeMarkdown(html)
      : '';
  const safeText =
    typeof text === 'string' && text.trim().length > 0
      ? text.replace(/\r\n/g, '\n').trim()
      : '';

  if (safeHtmlMd && (!safeText || safeHtmlMd.includes(']('))) {
    return safeHtmlMd;
  }
  return safeText || safeHtmlMd;
}

export function createPlainTextSnippet(
  text?: string | null,
  html?: string | null,
  maxLength = 120,
): string {
  const plain = toSafePlainText(text, html).replace(/\s+/g, ' ').trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trimEnd()}…`;
}
