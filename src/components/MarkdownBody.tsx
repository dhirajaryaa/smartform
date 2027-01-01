import { Fragment } from 'react';
import {
  MarkdownInlineToken,
  parseSafeMarkdown,
} from '@/utils/markdown';

interface MarkdownBodyProps {
  markdown: string;
}

function renderInlines(tokens: MarkdownInlineToken[]) {
  return tokens.map((token, idx) => {
    if (token.type === 'text') {
      return <Fragment key={idx}>{token.text}</Fragment>;
    }
    if (token.type === 'bold') {
      return (
        <strong key={idx} className="font-semibold text-[var(--sf-ink)]">
          {token.text}
        </strong>
      );
    }
    if (token.type === 'italic') {
      return (
        <em key={idx} className="italic">
          {token.text}
        </em>
      );
    }
    if (token.type === 'code') {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] font-mono text-[11.5px] text-[var(--sf-ink)] break-all"
        >
          {token.text}
        </code>
      );
    }
    return (
      <a
        key={idx}
        href={token.href}
        target="_blank"
        rel="noopener noreferrer"
        title={token.href}
        className="text-[var(--sf-accent-text)] underline underline-offset-2 hover:opacity-85 break-all"
      >
        {token.label}
      </a>
    );
  });
}

function MarkdownBody({ markdown }: MarkdownBodyProps) {
  const blocks = parseSafeMarkdown(markdown);

  if (blocks.length === 0) {
    return (
      <p className="text-[12.5px] text-[var(--sf-ink-muted)]">
        (Empty message)
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 text-[12.5px] leading-[1.55] text-[var(--sf-ink-secondary)] select-text break-words">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? 'text-[14px]'
              : block.level === 2
                ? 'text-[13.5px]'
                : 'text-[13px]';
          return (
            <h4
              key={idx}
              className={`${sizeClass} font-semibold text-[var(--sf-ink)] leading-snug`}
            >
              {renderInlines(block.inlines)}
            </h4>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={idx} className="m-0">
              {renderInlines(block.inlines)}
            </p>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="m-0 pl-2.5 border-l-2 border-[var(--sf-accent)] text-[var(--sf-ink-muted)]"
            >
              {renderInlines(block.inlines)}
            </blockquote>
          );
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={idx}
              className={`m-0 pl-4 flex flex-col gap-1 ${
                block.ordered ? 'list-decimal' : 'list-disc'
              }`}
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlines(item)}</li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'codeblock') {
          return (
            <pre
              key={idx}
              className="m-0 p-2 rounded-lg bg-[var(--sf-surface-subtle)] border border-[var(--sf-border)] font-mono text-[11.5px] text-[var(--sf-ink)] overflow-x-auto whitespace-pre-wrap break-all"
            >
              {block.text}
            </pre>
          );
        }

        return <hr key={idx} className="border-0 border-t border-[var(--sf-border)] my-0.5" />;
      })}
    </div>
  );
}

export default MarkdownBody;
