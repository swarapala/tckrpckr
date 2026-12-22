import React from 'react';
import ReactMarkdown, { Components } from 'react-markdown';

const components: Components = {
  p: ({children}) => <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>,
  strong: ({children}) => <strong className="font-semibold">{children}</strong>,
  em: ({children}) => <em>{children}</em>,
  ul: ({children}) => <ul className="list-disc ml-4 mb-3 space-y-1">{children}</ul>,
  ol: ({children}) => <ol className="list-decimal ml-4 mb-3 space-y-1">{children}</ol>,
  li: ({children}) => <li className="leading-relaxed">{children}</li>,
  a: ({children, href}) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline break-words">
      {children}
    </a>
  ),
  code: ({children}) => (
    <code className="bg-white/10 px-2 py-0.5 rounded text-white/70 text-sm">
      {children}
    </code>
  ),
  pre: ({children}) => (
    <pre className="bg-white/10 p-3 rounded-lg overflow-x-auto mb-3">
      {children}
    </pre>
  ),
  h1: ({children}) => <h1 className="text-xl mt-6 first:mt-0 mb-2">{children}</h1>,
  h2: ({children}) => <h2 className="text-lg mt-6 first:mt-0 mb-2">{children}</h2>,
  h3: ({children}) => <h3 className="text-base mt-5 first:mt-0 mb-2 text-white">{children}</h3>,
  blockquote: ({children}) => (
    <blockquote className="border-l-4 border-emerald-600 pl-4 italic my-3 text-white/80">
      {children}
    </blockquote>
  ),
};

/** Text written by the research assistant, in the app's own styles. */
const Markdown: React.FC<{ children: string }> = ({ children }) => (
  <div className="prose prose-invert prose-sm max-w-none">
    <ReactMarkdown components={components}>{children}</ReactMarkdown>
  </div>
);

export default Markdown;
