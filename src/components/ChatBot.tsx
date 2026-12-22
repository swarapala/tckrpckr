import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { chatWithAI, ApiError } from '../services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  /** The greeting and error notes are shown but aren't part of the conversation */
  notice?: boolean;
}

/** Holds one conversation. Lives above the page so it isn't lost when another page is opened. */
export const useConversation = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  // Goes up when a new conversation starts, so a late answer to the old one is dropped
  const round = useRef(0);

  const add = (role: Message['role'], content: string, notice = false) =>
    setMessages((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, role, content, notice, timestamp: new Date() }]);

  const send = async (text: string) => {
    const asked = round.current;
    const history = messages.filter((m) => !m.notice).map(({ role, content }) => ({ role, content }));
    add('user', text);
    setIsLoading(true);
    try {
      const { response } = await chatWithAI(text, history);
      if (asked === round.current) add('assistant', response);
    } catch (error) {
      if (asked === round.current) add('assistant', (error as ApiError).message, true);
    } finally {
      if (asked === round.current) setIsLoading(false);
    }
  };

  const reset = () => {
    round.current += 1;
    setMessages([]);
    setIsLoading(false);
  };

  return { messages, isLoading, send, reset };
};

const ChatBot: React.FC<{ conversation: ReturnType<typeof useConversation> }> = ({ conversation }) => {
  const { isLoading, send, reset } = conversation;
  const [greeting] = useState<Message[]>([
    {
      id: 'greeting',
      role: 'assistant',
      content: "Hello! I'm your AI research assistant. Ask me in plain English about:\n\n- **A company** - what it does, how it makes money, recent results\n- **The news** - why a stock or the market moved\n- **Investing concepts** - P/E ratios, dividends, bonds, diversification\n- **Risks** - what to watch out for with a stock or sector\n\nI search the web for current information and cite my sources. This is educational research, not financial advice.",
      timestamp: new Date(),
    },
  ]);
  const messages = [...greeting, ...conversation.messages];
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    // The welcome message is read from its top; follow the conversation after that
    if (messages.length > 1) scrollToBottom();
  }, [messages.length]);

  const handleSend = () => {
    if (!input.trim() || isLoading) return;
    send(input.trim());
    setInput('');
  };

  const quickQuestions = [
    'What does a P/E ratio tell me?',
    'How should a retirement portfolio be diversified?',
    'What moved the market this week?',
    'How do dividend stocks compare with bonds?',
  ];

  return (
    <div className="h-full flex flex-col md:space-y-4">
      {/* Header */}
      <div className="[@media(max-height:500px)]:hidden px-4 pt-5 pb-4 border-b border-white/10 md:p-0 md:border-b-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[1.9rem] leading-tight">Research assistant</h2>
          {messages.length > 1 && (
            <button
              onClick={reset}
              className="shrink-0 px-3 py-2 text-sm border border-white/15 hover:bg-white/5 rounded-lg transition-colors"
            >
              Start over
            </button>
          )}
        </div>
        <p className="text-white/75 mt-1 text-sm md:text-base">
          <span className="hidden md:inline">Ask about a company, a market term, or recent news. </span>Answers come from Claude, an AI model, and can be wrong.
        </p>
      </div>

      {/* Messages Container */}
      <div className="flex-1 min-h-0 bg-black rounded-xl md:border border-white/10 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-4 ${
                message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              <div
                className={`flex-1 max-w-3xl ${
                  message.role === 'user' ? 'text-right' : 'text-left'
                }`}
              >
                <div
                  className={`inline-block rounded-lg px-4 py-3 md:px-5 md:py-4 ${
                    message.role === 'user'
                      ? 'bg-emerald-700 text-onaccent'
                      : 'bg-white/5 text-white border border-white/10'
                  }`}
                >
                  {message.role === 'assistant' ? (
                    <div className="prose prose-invert prose-sm max-w-none">
                      <ReactMarkdown
                        components={{
                          p: ({children}) => <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>,
                          strong: ({children}) => <strong className="font-semibold">{children}</strong>,
                          em: ({children}) => <em>{children}</em>,
                          ul: ({children}) => <ul className="list-disc ml-4 mb-3 space-y-1">{children}</ul>,
                          ol: ({children}) => <ol className="list-decimal ml-4 mb-3 space-y-1">{children}</ol>,
                          li: ({children}) => <li className="leading-relaxed">{children}</li>,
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
                          h1: ({children}) => <h1 className="text-xl mb-2">{children}</h1>,
                          h2: ({children}) => <h2 className="text-lg mb-2">{children}</h2>,
                          h3: ({children}) => <h3 className="text-base mb-2 text-white">{children}</h3>,
                          blockquote: ({children}) => (
                            <blockquote className="border-l-4 border-emerald-600 pl-4 italic my-3 text-white/80">
                              {children}
                            </blockquote>
                          ),
                        }}
                      >
                        {message.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <p className="leading-relaxed whitespace-pre-wrap">{message.content}</p>
                  )}
                </div>
                <div className={`text-xs text-white/70 mt-2 flex items-center gap-2 ${message.role === 'user' ? 'justify-end' : ''}`}>
                  <span>{message.timestamp.toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}</span>
                </div>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-4">
              <div className="bg-white/5 rounded-lg px-5 py-4">
                <div className="flex gap-2 items-center">
                  <span className="text-white/70" role="status">Researching…</span>
                </div>
              </div>
            </div>
          )}

          {/* Quick Questions */}
          {messages.length === 1 && (
            <div className="pt-2">
              <div className="section-label mb-3">Try asking</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {quickQuestions.map((question, idx) => (
                  <button
                    key={idx}
                    onClick={() => setInput(question)}
                    className="text-left text-sm border border-white/10 hover:bg-white/5 rounded-lg px-4 py-3 transition-colors"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="border-t border-white/10 p-3 md:p-4 bg-black">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
              placeholder="Ask about a stock, a term, or the market"
              className="flex-1 min-w-0 bg-white/5 border border-white/15 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              disabled={isLoading}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-onaccent px-6 py-3 rounded-lg transition-colors flex items-center gap-2"
            >
              Send
            </button>
          </div>
          <div className="text-sm text-white/70 mt-2">
            For information only, not financial advice.
            <span className="hidden md:inline"> Check important figures before acting on them.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatBot;