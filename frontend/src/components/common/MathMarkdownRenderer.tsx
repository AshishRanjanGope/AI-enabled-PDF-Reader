import React from 'react';
import { KaTeXMath } from './KaTeXMath';

interface MathMarkdownRendererProps {
  content: string;
  className?: string;
}

export const MathMarkdownRenderer: React.FC<MathMarkdownRendererProps> = ({ content, className = '' }) => {
  // Parse paragraphs and math blocks
  const renderFormattedText = (text: string) => {
    // Split into display math ($$...$$) first
    const blockParts = text.split(/(\$\$[\s\S]*?\$\$)/g);

    return blockParts.map((part, bIdx) => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        return <KaTeXMath key={bIdx} math={part} block={true} />;
      }

      // Inside non-block parts, split by inline math ($...$)
      const inlineParts = part.split(/(\$[^\$\n]+?\$)/g);

      return (
        <span key={bIdx}>
          {inlineParts.map((sub, iIdx) => {
            if (sub.startsWith('$') && sub.endsWith('$')) {
              return <KaTeXMath key={iIdx} math={sub} block={false} />;
            }

            // Bold formatting **text**
            const boldParts = sub.split(/(\*\*[^*]+?\*\*)/g);
            return (
              <span key={iIdx}>
                {boldParts.map((chunk, cIdx) => {
                  if (chunk.startsWith('**') && chunk.endsWith('**')) {
                    return <strong key={cIdx} className="font-semibold text-slate-800 dark:text-slate-100">{chunk.slice(2, -2)}</strong>;
                  }
                  return chunk;
                })}
              </span>
            );
          })}
        </span>
      );
    });
  };

  const lines = content.split('\n');

  return (
    <div className={`space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300 ${className}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-bold text-base text-slate-900 dark:text-white mt-3 mb-1 border-b border-slate-200 dark:border-slate-800 pb-1">
              {renderFormattedText(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="font-bold text-lg text-slate-900 dark:text-white mt-4 mb-2">
              {renderFormattedText(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-brand-500 font-bold select-none">•</span>
              <span>{renderFormattedText(trimmed.slice(2))}</span>
            </div>
          );
        }
        return (
          <p key={idx}>
            {renderFormattedText(trimmed)}
          </p>
        );
      })}
    </div>
  );
};
