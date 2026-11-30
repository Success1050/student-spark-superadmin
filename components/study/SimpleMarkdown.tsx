"use client";

import React from "react";

/**
 * Strips Markdown formatting tokens so card previews, plain labels, and TTS playback
 * read as clean natural prose without raw `#`, `*`, `_`, `` ` ``, or `>` characters.
 */
export function stripMarkdown(raw: string): string {
  return String(raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s*/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/_([^_\n]+)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^[-*_]{3,}$/gm, "")
    .replace(/[#*_`>]+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(
    /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g,
  );
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("__") && token.endsWith("__") && token.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <span key={idx} className="underline decoration-indigo-500/60 underline-offset-2">
          {linkMatch[1]}
        </span>
      );
    }
    const cleaned = token.replace(/\*\*/g, "").replace(/(^|\s)#{1,6}\s+/g, "$1");
    return <React.Fragment key={idx}>{cleaned}</React.Fragment>;
  });
}

/**
 * Deterministic Markdown renderer for AI Tutor responses, note summaries,
 * marketplace chapters, and past-question explanations using pure React nodes.
 */
export function SimpleMarkdown({
  content,
  className = "",
  inheritFontSize = false,
}: {
  content: string;
  className?: string;
  inheritFontSize?: boolean;
}) {
  const lines = String(content || "").split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];
  let quoteLines: string[] = [];
  let codeLines: string[] = [];
  let inCode = false;

  const flushBlocks = (keyPrefix: number) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyPrefix}`} className="my-1.5 list-disc space-y-1 pl-5">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={`ol-${keyPrefix}`} className="my-1.5 list-decimal space-y-1 pl-5">
          {orderedItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      orderedItems = [];
    }
    if (quoteLines.length > 0) {
      blocks.push(
        <blockquote
          key={`bq-${keyPrefix}`}
          className="my-2.5 rounded-r-xl border-l-4 border-indigo-500 bg-indigo-500/10 px-4 py-2.5 leading-relaxed"
        >
          {quoteLines.map((ql, i) => (
            <p key={i}>{renderInline(ql)}</p>
          ))}
        </blockquote>,
      );
      quoteLines = [];
    }
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      if (inCode) {
        blocks.push(
          <pre
            key={`code-${idx}`}
            className="my-2 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-slate-100"
          >
            <code>{codeLines.join("\n")}</code>
          </pre>,
        );
        codeLines = [];
        inCode = false;
      } else {
        flushBlocks(idx);
        inCode = true;
      }
      return;
    }

    if (inCode) {
      codeLines.push(line);
      return;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushBlocks(idx);
      blocks.push(<hr key={`hr-${idx}`} className="my-3 border-current/15" />);
      return;
    }

    const quoteMatch = trimmed.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      if (listItems.length > 0 || orderedItems.length > 0) flushBlocks(idx);
      quoteLines.push(quoteMatch[1]);
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (orderedItems.length > 0 || quoteLines.length > 0) flushBlocks(idx);
      listItems.push(bulletMatch[1]);
      return;
    }

    const orderMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (orderMatch) {
      if (listItems.length > 0 || quoteLines.length > 0) flushBlocks(idx);
      orderedItems.push(orderMatch[1]);
      return;
    }

    flushBlocks(idx);

    if (!trimmed) {
      blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls = inheritFontSize
        ? level === 1
          ? "mt-3 mb-1 text-[1.25em] font-extrabold leading-snug"
          : level === 2
            ? "mt-2.5 mb-1 text-[1.12em] font-extrabold leading-snug"
            : "mt-2 mb-0.5 text-[1.04em] font-bold leading-snug"
        : level === 1
          ? "mt-2 text-sm sm:text-base font-extrabold"
          : level === 2
            ? "mt-2 text-xs sm:text-sm font-extrabold"
            : "mt-1.5 text-xs font-bold uppercase tracking-wide opacity-90";
      blocks.push(
        <p key={`h-${idx}`} className={cls}>
          {renderInline(headingMatch[2])}
        </p>,
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(line)}
      </p>,
    );
  });

  flushBlocks(lines.length + 1);
  if (inCode && codeLines.length > 0) {
    blocks.push(
      <pre
        key="code-tail"
        className="my-2 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-slate-100"
      >
        <code>{codeLines.join("\n")}</code>
      </pre>,
    );
  }

  return <div className={`space-y-1.5 ${className}`}>{blocks}</div>;
}
