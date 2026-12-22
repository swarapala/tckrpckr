import React, { useState, useEffect } from 'react';
import { ExternalLink } from 'lucide-react';
import { fetchNews, NewsArticle as Article, ApiError } from '../services/api';

const News: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState('general');
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const categories = [
    { label: 'General', value: 'general' },
    { label: 'Forex', value: 'forex' },
    { label: 'Crypto', value: 'crypto' },
    { label: 'Merger', value: 'merger' },
  ];

  useEffect(() => {
    loadNews();
  }, [selectedCategory]);

  const loadNews = async () => {
    setLoading(true);
    try {
      setArticles(await fetchNews(selectedCategory));
      setError(null);
    } catch (err) {
      setArticles([]);
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  };

  const getTimeAgo = (timestamp: number) => {
    const now = new Date();
    const time = new Date(timestamp);
    const diffInMs = now.getTime() - time.getTime();
    const diffInMins = Math.floor(diffInMs / 60000);
    const diffInHours = Math.floor(diffInMs / 3600000);
    const diffInDays = Math.floor(diffInMs / 86400000);

    if (diffInMins < 60) {
      return `${diffInMins}m ago`;
    } else if (diffInHours < 24) {
      return `${diffInHours}h ago`;
    } else if (diffInDays < 7) {
      return `${diffInDays}d ago`;
    } else {
      return time.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 mx-auto mb-4"></div>
          <p className="text-white/80">Loading news…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[1.9rem] leading-tight">Market news</h2>
          <button onClick={loadNews} className="md:hidden px-3 py-2 text-sm border border-white/15 rounded-lg">
            Refresh
          </button>
        </div>
        <p className="text-white/75 mt-1">Headlines from major financial outlets, via Finnhub.</p>
      </div>

      {/* Category filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid grid-cols-4 w-full md:w-auto md:flex border border-white/15 rounded-lg overflow-hidden text-sm" role="group" aria-label="News category">
          {categories.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value)}
              aria-pressed={selectedCategory === cat.value}
              className={`px-1 md:px-4 py-2.5 md:py-2 border-r border-white/10 last:border-r-0 transition-colors ${
                selectedCategory === cat.value ? 'bg-emerald-700 text-onaccent' : 'text-white/75 hover:bg-white/5'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <button
          onClick={loadNews}
          className="hidden md:block ml-auto px-4 py-2 rounded-lg text-sm border border-white/15 hover:bg-white/5 transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* News feed */}
      <div className="bg-black rounded-xl border border-white/10 divide-y divide-white/10">
        {articles && articles.length > 0 ? (
          articles.map((article) => (
            <a
              key={article.id}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block hover:bg-white/5 transition-colors group"
            >
              <div className="flex gap-5 px-4 md:px-6 py-4 md:py-5">
                {article.image && (
                  <img
                    src={article.image}
                    alt=""
                    className="hidden sm:block w-40 h-24 object-cover rounded-lg flex-shrink-0 border border-white/10"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <h3 className="font-semibold text-lg group-hover:text-emerald-400 transition-colors line-clamp-3 md:line-clamp-2">
                      {article.title}
                    </h3>
                    <ExternalLink size={16} className="hidden md:block text-white/70 flex-shrink-0 mt-1" />
                  </div>
                  
                  <p className="text-sm text-white/75 mb-3 line-clamp-2">{article.summary}</p>
                  
                  <div className="flex items-center gap-3 text-xs text-white/70">
                    <span className="text-emerald-400">{article.source}</span>
                    <span>·</span>
                    <span>{getTimeAgo(article.publishedAt)}</span>
                  </div>
                </div>
              </div>
            </a>
          ))
        ) : (
          <div className="px-6 py-12 text-center">
            <h3 className="text-xl font-semibold mb-2">{error ? "News couldn't be loaded" : 'No news available'}</h3>
            <p className="text-white/75">{error || 'Try a different category.'}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default News;