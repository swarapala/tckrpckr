import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCompany, ApiError } from '../services/api';

const bigMoney = (n: number) =>
  n >= 1e12 ? `$${(n / 1e12).toFixed(2)} trillion` : n >= 1e9 ? `$${(n / 1e9).toFixed(1)} billion` : `$${Math.round(n / 1e6)} million`;

// The date has no time zone, so it's shown exactly as given
const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** P/E, dividend, next earnings and similar figures, each with a short explanation. */
const CompanyFigures: React.FC<{ ticker: string; price: number }> = ({ ticker, price }) => {
  const { data: company, isLoading, error } = useQuery({
    queryKey: ['company', ticker],
    queryFn: () => fetchCompany(ticker),
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  const foreign = !!company?.currency && company.currency !== 'USD';
  const figures = company
    ? [
        {
          label: 'P/E ratio',
          value: company.pe != null && company.pe > 0 ? company.pe.toFixed(1) : company.eps != null && company.eps < 0 ? 'None' : '—',
          note:
            company.eps != null && company.eps < 0
              ? 'The company lost money over the past year.'
              : 'Price compared with a year of profit per share.',
        },
        {
          label: 'Earnings per share',
          value: company.eps != null ? `${company.eps < 0 ? '−' : ''}$${Math.abs(company.eps).toFixed(2)}` : '—',
          note: 'Profit for each share over the past 12 months.',
        },
        {
          label: 'Dividend yield',
          value: company.dividendPerShare != null ? `${((company.dividendPerShare / price) * 100).toFixed(2)}%` : '—',
          note: company.dividendPerShare
            ? `About $${company.dividendPerShare.toFixed(2)} a share each year.`
            : company.dividendPerShare === 0
              ? "The company doesn't pay one."
              : foreign
                ? 'Not available for this company.'
                : 'Not available. Many companies pay none.',
        },
        {
          label: 'Next earnings',
          value: company.nextEarnings ? longDate(company.nextEarnings.date) : '—',
          note: company.nextEarnings
            ? `Expected date${company.nextEarnings.when ? `, ${company.nextEarnings.when} the market ${company.nextEarnings.when === 'before' ? 'opens' : 'closes'}` : ''}. It can change.`
            : 'No date is available yet.',
        },
        {
          label: 'Market value',
          value: company.marketCap != null ? bigMoney(company.marketCap) : '—',
          note: 'The price of all its shares together.',
        },
        {
          label: 'Beta',
          value: company.beta != null ? company.beta.toFixed(2) : '—',
          note: 'Above 1 has moved more than the market, below 1 less.',
        },
      ]
    : [];

  return (
    <div className="bg-black rounded-xl border border-white/10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 md:px-6 py-4 border-b border-white/10">
        <h3 className="section-label">Company figures</h3>
        {company?.industry && <span className="text-sm text-white/70">{company.industry}</span>}
      </div>
      {isLoading ? (
        <p className="px-4 md:px-6 py-8 text-white/75">Loading company figures…</p>
      ) : error ? (
        <p className="px-4 md:px-6 py-8 text-white/75">{(error as ApiError).message}</p>
      ) : !company ? (
        <p className="px-4 md:px-6 py-8 text-white/75">
          There are no company figures for {ticker}. This is normal for funds, which hold many companies.
        </p>
      ) : (
        <>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-px bg-white/10">
            {figures.map((f) => (
              <div key={f.label} className="bg-black px-4 md:px-6 py-4">
                <div className="flex items-baseline justify-between gap-3 sm:block">
                  <dt className="section-label sm:mb-1">{f.label}</dt>
                  <dd className="text-lg text-right sm:text-left">{f.value}</dd>
                </div>
                <p className="text-sm text-white/70 mt-1">{f.note}</p>
              </div>
            ))}
          </dl>
          {foreign && (
            <p className="px-4 md:px-6 py-3 border-t border-white/10 text-sm text-white/75">
              This company reports in {company.currency}, so its dollar amounts aren't shown.
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default CompanyFigures;
