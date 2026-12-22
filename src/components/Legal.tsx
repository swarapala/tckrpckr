import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Wordmark from './Wordmark';
import { CONTACT_EMAIL } from '../lib/contact';

const UPDATED = 'December 22, 2026';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h2 className="text-xl mb-2">{title}</h2>
    <div className="space-y-3 text-white/80 leading-relaxed">{children}</div>
  </section>
);

const Contact: React.FC = () =>
  CONTACT_EMAIL ? (
    <Section title="Questions">
      <p>
        Write to{' '}
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-emerald-400 underline">
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </Section>
  ) : null;

const Page: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · strikewiz`;
    window.scrollTo(0, 0);
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="min-h-screen min-h-[100dvh] bg-page">
      <header className="panel-green px-4 py-5 flex justify-center">
        <Link to="/" aria-label="strikewiz home">
          <Wordmark />
        </Link>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-8 md:py-12 space-y-8">
        <div>
          <h1 className="text-[1.9rem] leading-tight">{title}</h1>
          <p className="text-white/70 mt-1">Last updated {UPDATED}</p>
        </div>
        {children}
        <nav className="border-t border-white/10 pt-4 flex flex-wrap gap-x-6 text-emerald-400">
          <Link to="/" className="py-2 underline">Back to strikewiz</Link>
          <Link to="/terms" className="py-2 underline">Terms</Link>
          <Link to="/privacy" className="py-2 underline">Privacy</Link>
        </nav>
      </main>
    </div>
  );
};

export const Terms: React.FC = () => (
  <Page title="Terms of use">
    <Section title="What strikewiz is">
      <p>
        strikewiz is a free website for researching US stocks and funds. It's for education and information only. By
        creating an account, you agree to these terms.
      </p>
    </Section>
    <Section title="Not financial advice">
      <p>
        Nothing on strikewiz is a recommendation to buy, sell or hold anything, and nothing here is written for your
        personal situation. strikewiz isn't a broker or an investment adviser, and it never places trades.
      </p>
      <p>Investing can lose money. Your decisions are your own, so consider speaking with a licensed professional first.</p>
    </Section>
    <Section title="Prices can be late or wrong">
      <p>
        Prices, charts and news come from other companies. They can be delayed by 15 minutes or more, incomplete or
        incorrect. Check with your broker before you act on any figure.
      </p>
    </Section>
    <Section title="The research assistant can be wrong">
      <p>
        Its answers and the stock summaries are written by an AI model, and it can make mistakes. Check important facts
        at their source. The number of questions you can ask is limited, and so is the number the whole site answers each day.
      </p>
    </Section>
    <Section title="Your account">
      <ul className="list-disc ml-5 space-y-1">
        <li>You need to be 18 or older to have an account.</li>
        <li>Keep your password to yourself.</li>
        <li>Don't try to break, overload or copy data in bulk from the site.</li>
        <li>You can delete your account at any time in Settings.</li>
      </ul>
      <p>An account that is used to harm the site or other people may be closed.</p>
    </Section>
    <Section title="No guarantee">
      <p>
        strikewiz is provided as it is, without any warranty. It may change, stop working or shut down. As far as the law
        allows, strikewiz and its developer aren't responsible for losses that come from using it.
      </p>
    </Section>
    <Section title="Changes">
      <p>If these terms change, the new version appears on this page with a new date.</p>
    </Section>
    <Contact />
  </Page>
);

export const Privacy: React.FC = () => (
  <Page title="Privacy">
    <Section title="What is saved">
      <ul className="list-disc ml-5 space-y-1">
        <li>Your name, your email address and an encrypted form of your password.</li>
        <li>The positions, options and watchlist you enter.</li>
        <li>
          The ticker, shares and cost of positions you import. The file itself is read in your browser and isn't kept or
          sent to us.
        </li>
        <li>How many research assistant questions you've asked in the past hour and day, to keep to the limits.</li>
        <li>Whether you've turned on the weekly email, and the last week it was sent.</li>
        <li>Your text size, color theme, menu width and sign-in, kept in your own browser.</li>
      </ul>
      <p>strikewiz never asks for your brokerage password, and it doesn't connect to your brokerage account.</p>
    </Section>
    <Section title="What it's used for">
      <p>
        Only to run the site: to sign you in, show your portfolio, options and watchlist, answer your questions, and send
        the weekly email if you turn it on. Your
        information isn't sold, and there are no ads or advertising trackers.
      </p>
    </Section>
    <Section title="Companies that help run the site">
      <ul className="list-disc ml-5 space-y-1">
        <li>Supabase stores accounts, portfolios, options and watchlists.</li>
        <li>Vercel hosts the site and keeps technical logs, such as the time of a request.</li>
        <li>
          Anthropic receives what you type to the research assistant, along with earlier messages in the same
          conversation, to write an answer. Don't include private details, such as account numbers.
        </li>
        <li>Alpaca and Finnhub supply prices, company figures and news. They receive ticker symbols, not who asked.</li>
        <li>
          Resend delivers the weekly email, if you turn it on. It receives your email address and the email itself, which
          lists the stocks you hold but not how many shares or what they're worth.
        </li>
        <li>Google Fonts supplies the lettering, so your browser contacts Google when a page loads.</li>
      </ul>
    </Section>
    <Section title="Assistant conversations">
      <p>
        strikewiz doesn't save your conversations. They disappear when you close or reload the page, or sign out.
        Anthropic handles what it receives under its own privacy terms.
      </p>
    </Section>
    <Section title="Deleting your information">
      <p>
        Open Settings and choose Delete account. Your account, positions, options and watchlist are removed right away. Copies in
        our database provider's backups are removed as those backups expire.
      </p>
    </Section>
    <Section title="Changes">
      <p>If this page changes, the new version appears here with a new date.</p>
    </Section>
    <Contact />
  </Page>
);
