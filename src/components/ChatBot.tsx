import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { chatWithAI, ApiError } from '../services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const ChatBot: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: "Hello! I'm your AI research assistant. Ask me in plain English about:\n\n- **A company** - what it does, how it makes money, recent results\n- **The news** - why a stock or the market moved\n- **Investing concepts** - P/E ratios, dividends, bonds, diversification\n- **Risks** - what to watch out for with a stock or sector\n\nI search the web for current information and cite my sources. This is educational research, not financial advice.",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await chatWithAI(input);
      
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.response,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: (error as ApiError).message,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const quickQuestions = [
    'What does a P/E ratio tell me?',
    'How should a retirement portfolio be diversified?',
    'What moved the market this week?',
    'How do dividend stocks compare with bonds?',
  ];

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* Header */}
      <div className="bg-black rounded-xl p-6 border border-white/10">
        <h2 className="text-3xl font-bold flex items-center gap-3 mb-2">
          Research assistant
        </h2>
        <p className="text-white/75">
          Ask about a company, a market term, or recent news. Answers come from Claude, an AI model, and can be wrong.
        </p>
      </div>

      {/* Messages Container */}
      <div className="flex-1 bg-black rounded-xl border border-white/10 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-4 ${
                message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              <div
                className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                  message.role === 'user'
                    ? 'bg-emerald-700 text-onaccent'
                    : 'bg-white/10 text-white/80'
                }`}
              >
                {message.role === 'user' ? <User size={20} /> : <Bot size={20} />}
              </div>

              <div
                className={`flex-1 max-w-3xl ${
                  message.role === 'user' ? 'text-right' : 'text-left'
                }`}
              >
                <div
                  className={`inline-block rounded-lg px-5 py-4 ${
                    message.role === 'user'
                      ? 'bg-emerald-700 text-onaccent'
                      : 'bg-white/5 text-white'
                  }`}
                >
                  {message.role === 'assistant' ? (
                    <div className="prose prose-invert prose-sm max-w-none">
                      <ReactMarkdown
                        components={{
                          p: ({children}) => <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>,
                          strong: ({children}) => <strong className="text-white/70 font-semibold">{children}</strong>,
                          em: ({children}) => <em>{children}</em>,
                          ul: ({children}) => <ul className="list-disc ml-4 mb-3 space-y-1">{children}</ul>,
                          ol: ({children}) => <ol className="list-decimal ml-4 mb-3 space-y-1">{children}</ol>,
                          li: ({children}) => <li className="leading-relaxed">{children}</li>,
                          code: ({children}) => (
                            <code className="bg-white/10 px-2 py-0.5 rounded text-white/70 text-sm font-mono">
                              {children}
                            </code>
                          ),
                          pre: ({children}) => (
                            <pre className="bg-white/10 p-3 rounded-lg overflow-x-auto mb-3">
                              {children}
                            </pre>
                          ),
                          h1: ({children}) => <h1 className="text-xl font-bold mb-2 text-white/70">{children}</h1>,
                          h2: ({children}) => <h2 className="text-lg font-bold mb-2 text-white/70">{children}</h2>,
                          h3: ({children}) => <h3 className="text-base font-bold mb-2 text-white">{children}</h3>,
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
                <div className="text-sm text-white/60 mt-2 flex items-center gap-2">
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
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-white/10 text-white/80 flex items-center justify-center">
                <Bot size={20} />
              </div>
              <div className="bg-white/5 rounded-lg px-5 py-4">
                <div className="flex gap-2 items-center">
                  <div className="w-2 h-2 bg-white rounded-full animate-bounce"></div>
                  <div
                    className="w-2 h-2 bg-white rounded-full animate-bounce"
                    style={{ animationDelay: '0.2s' }}
                  ></div>
                  <div
                    className="w-2 h-2 bg-white rounded-full animate-bounce"
                    style={{ animationDelay: '0.4s' }}
                  ></div>
                  <span className="ml-2 text-sm text-white/75">Thinking...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Questions */}
        {messages.length === 1 && (
          <div className="border-t border-white/10 p-4 bg-black">
            <div className="text-sm text-white/75 mb-3">Try asking</div>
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

        {/* Input Area */}
        <div className="border-t border-white/10 p-4 bg-black">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
              placeholder="Ask about a stock, a term, or the market"
              className="flex-1 bg-white/5 border border-white/15 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              disabled={isLoading}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className="bg-emerald-700 hover:bg-emerald-800 disabled:bg-white/10 disabled:cursor-not-allowed text-onaccent px-6 py-3 rounded-lg transition-colors flex items-center gap-2"
            >
              <Send size={18} />
            </button>
          </div>
          <div className="text-sm text-white/60 mt-2">
            For information only, not financial advice. Check important figures before acting on them.
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatBot;