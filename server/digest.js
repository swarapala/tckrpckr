// The weekly email: which week it covers, and how it's worded and laid out. Kept apart from the sending
// (digestRoutes.js) so it can be tested without API keys.

const SITE = 'https://strikewiz.com';
const DAY = 24 * 60 * 60 * 1000;
const MAX_NEWS_STOCKS = 6;
const HEADLINES_PER_STOCK = 2;

const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/** The last full trading week before `today` (YYYY-MM-DD in New York), as its Monday and Friday. */
function lastWeek(today) {
  const daysSinceFriday = ((new Date(today).getUTCDay() + 1) % 7) + 1; // Saturday is 1, Friday is 7
  const friday = addDays(today, -daysSinceFriday);
  return { monday: addDays(friday, -4), friday };
}

/** December 14 to 18, or November 30 to December 4 */
function weekLabel({ monday, friday }) {
  const month = (date) => new Date(date).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const day = (date) => Number(date.slice(8));
  return `${month(monday)} ${day(monday)} to ${month(monday) === month(friday) ? '' : `${month(friday)} `}${day(friday)}`;
}

/**
 * How far a stock moved over the week: its last close of the week against its last close of the week before.
 * `bars` are daily, oldest first. Null if it didn't trade in both weeks.
 */
function weekMove(bars, { monday, friday }) {
  const day = (bar) => bar.Timestamp.slice(0, 10);
  const during = bars.filter((b) => day(b) >= monday && day(b) <= friday);
  const before = bars.filter((b) => day(b) < monday && day(b) >= addDays(monday, -7));
  if (!during.length || !before.length) return null;
  const price = during[during.length - 1].ClosePrice;
  return { price, change: price / before[before.length - 1].ClosePrice - 1 };
}

// Words that say what kind of company or share it is, not which one
const NAME_ENDINGS =
  /[\s,]+(inc|incorporated|corp|corporation|company|companies|co|ltd|limited|plc|holdings?|group|class [a-z]|common stock|ordinary shares?|american depositary shares?|new|the|\(the\)|n\.?v|s\.?a|&)\.?$/i;
const COMMON_FIRST_WORDS = new Set(
  'american america bank first general global international national new united us southern western advanced applied digital home texas'.split(' ')
);

/** Apple Inc. Common Stock becomes Apple */
function shortName(name) {
  let short = String(name || '').trim().replace(/^the /i, '');
  for (let next = short.replace(NAME_ENDINGS, ''); next !== short; next = short.replace(NAME_ENDINGS, '')) short = next;
  return short;
}

/** Whether a headline names the company. Finnhub also sends general market articles for each stock. */
function isAbout(title, symbol, name) {
  const text = String(title || '');
  const has = (word, flags = '') =>
    new RegExp(`(^|[^A-Za-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^A-Za-z0-9])`, flags).test(text);
  // Short tickers such as T or ON are also ordinary words, so those only count in brackets
  if (symbol.length > 2 ? has(symbol) : text.includes(`(${symbol})`) || text.includes(`:${symbol})`)) return true;
  if (symbol === 'GOOGL' || symbol === 'GOOG') return has('Google') || has('Alphabet');
  // A fund's name starts with the company that runs it, which has news of its own
  if (/\b(ETF|ETN|Fund|Trust|iShares|SPDR)\b/i.test(name || '')) return false;
  const short = shortName(name);
  const first = short.split(' ')[0].replace(/[.,]$/, '');
  const wanted = first.length < 4 || COMMON_FIRST_WORDS.has(first.toLowerCase()) ? short : first;
  return wanted.length > 1 && has(wanted);
}

/** A few headlines about one stock from that week, each story once. */
function pickHeadlines(articles, symbol, name) {
  const seen = new Set();
  return articles
    .filter((a) => /^https?:\/\//.test(a.url || '') && isAbout(a.title, symbol, name))
    .filter((a) => {
      const key = a.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      return seen.has(key) ? false : seen.add(key);
    })
    .slice(0, HEADLINES_PER_STOCK);
}

const escape = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const money = (n) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const size = (fraction) => `${Math.abs(fraction * 100).toFixed(1)}%`;
const isFlat = (fraction) => Math.abs(fraction) < 0.0005;
const moved = (fraction) => (isFlat(fraction) ? 'No change' : `${fraction > 0 ? 'Up' : 'Down'} ${size(fraction)}`);
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** One or two plain sentences that sum up the week. */
function openingLines(stocks, market) {
  const priced = stocks.filter((s) => s.move);
  if (!priced.length) return "Prices weren't available for your stocks this week.";
  const up = priced.filter((s) => !isFlat(s.move.change) && s.move.change > 0).length;
  const down = priced.filter((s) => !isFlat(s.move.change) && s.move.change < 0).length;
  const flat = priced.length - up - down;
  const counts = [up && `${up} rose`, down && `${down} fell`, flat && `${flat} didn't change`].filter(Boolean);
  const first =
    priced.length === 1
      ? `${priced[0].symbol} ${isFlat(priced[0].move.change) ? "didn't change" : `${up ? 'rose' : 'fell'} ${size(priced[0].move.change)}`} this week.`
      : `Of your ${priced.length} stocks and funds, ${list(counts)} this week.`;
  if (!market) return first;
  const spy = isFlat(market.change) ? "didn't change" : `${market.change > 0 ? 'rose' : 'fell'} ${size(market.change)}`;
  return `${first} For comparison, SPY, a fund that follows 500 large US companies, ${spy}.`;
}

/** Biggest moves first, and stocks without a price last. */
const moveSize = (stock) => (stock.move ? Math.abs(stock.move.change) : -1);
const byMove = (a, b) => moveSize(b) - moveSize(a);

/**
 * Builds the email. `stocks` is [{ symbol, name, move: { price, change } | null, headlines: [] }], and
 * `market` is the week's move in SPY. Only prices and percentages are included, never share counts or
 * totals, because email is less private than the site.
 */
function buildEmail({ week, stocks, market, stopUrl }) {
  const label = weekLabel(week);
  const sorted = [...stocks].sort(byMove);
  const withNews = sorted.filter((s) => s.headlines?.length);
  const opening = openingLines(sorted, market);
  const date = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
  const about = 'Moves compare the last closing price of the week with the week before. Dividends are not included.';
  const why = 'You get this email because you turned it on in your strikewiz settings.';
  const advice = 'strikewiz is for education and research. It is not financial advice. Prices can be late or wrong, so check with your broker before you act.';

  const serif = "font-family:'Libre Caslon Text',Georgia,'Times New Roman',serif;font-weight:400;";
  const cell = 'padding:14px 0;border-bottom:1px solid #dfe3e0;vertical-align:top;';
  const color = (change) => (isFlat(change) ? '#1b211e' : change > 0 ? '#156844' : '#9e2222');

  const rows = sorted
    .map(
      ({ symbol, name, move }) => `
          <tr>
            <td style="${cell}"><strong style="font-weight:600;">${escape(symbol)}</strong>${
              name ? `<br><span style="font-size:16px;color:#4f5a55;">${escape(shortName(name))}</span>` : ''
            }</td>
            <td align="right" style="${cell}padding-left:12px;white-space:nowrap;">${
              move
                ? `${money(move.price)}<br><span style="color:${color(move.change)};">${moved(move.change)}</span>`
                : 'No price'
            }</td>
          </tr>`
    )
    .join('');

  const news = withNews
    .map(
      ({ symbol, name, headlines }) => `
        <h3 style="margin:24px 0 4px;font-size:18px;font-weight:600;">${escape(shortName(name) || symbol)} (${escape(symbol)})</h3>${headlines
          .map(
            (a) => `
        <p style="margin:0 0 14px;"><a href="${escape(a.url)}" style="color:#104a37;">${escape(a.title)}</a><br><span style="font-size:16px;color:#4f5a55;">${escape(a.source || 'News')}, ${date(a.publishedAt)}</span></p>`
          )
          .join('')}`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>Your stocks, ${label}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;color:#1b211e;font-family:'Source Sans 3','Segoe UI',Helvetica,Arial,sans-serif;font-size:18px;line-height:1.5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
  <tr><td align="center" bgcolor="#0f3328" style="padding:24px 20px;border-bottom:2px solid #be9a54;">
    <a href="${SITE}" style="${serif}font-size:30px;color:#f0eee4;text-decoration:none;">strikewiz</a>
  </td></tr>
  <tr><td align="center" style="padding:0 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-collapse:collapse;text-align:left;">
      <tr><td style="padding:32px 0 24px;">
        <h1 style="${serif}margin:0 0 4px;font-size:28px;line-height:1.25;">Your stocks this week</h1>
        <p style="margin:0 0 20px;color:#4f5a55;">${label}</p>
        <p style="margin:0 0 20px;">${escape(opening)}</p>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:18px;border-top:1px solid #1b211e;">
          <tr>
            <th align="left" style="padding:8px 0;border-bottom:1px solid #dfe3e0;font-size:16px;font-weight:400;color:#4f5a55;">Stock or fund</th>
            <th align="right" style="padding:8px 0;border-bottom:1px solid #dfe3e0;font-size:16px;font-weight:400;color:#4f5a55;">Price and move</th>
          </tr>${rows}
        </table>
        <p style="margin:12px 0 0;font-size:16px;color:#4f5a55;">${about}</p>${
          news && `
        <h2 style="${serif}margin:36px 0 0;font-size:23px;">In the news</h2>${news}`
        }
        <p style="margin:32px 0 0;"><a href="${SITE}" style="display:inline-block;padding:12px 22px;background:#10382b;color:#ffffff;text-decoration:none;">Open strikewiz</a></p>
      </td></tr>
      <tr><td style="padding:20px 0 40px;border-top:1px solid #dfe3e0;font-size:16px;color:#4f5a55;">
        <p style="margin:0 0 12px;">${advice}</p>
        <p style="margin:0;">${why}${stopUrl ? ` <a href="${escape(stopUrl)}" style="color:#104a37;">Stop this email</a>` : ''}</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  const text = [
    `Your stocks this week\n${label}`,
    opening,
    sorted.map((s) => `${s.symbol}: ${s.move ? `${money(s.move.price)}, ${moved(s.move.change).toLowerCase()}` : 'no price'}`).join('\n'),
    about,
    ...withNews.map((s) => `${shortName(s.name) || s.symbol} (${s.symbol})\n${s.headlines.map((a) => `${a.title} (${a.source || 'News'}, ${date(a.publishedAt)})\n${a.url}`).join('\n')}`),
    `Open strikewiz: ${SITE}`,
    advice,
    `${why}${stopUrl ? ` Stop this email: ${stopUrl}` : ''}`,
  ].join('\n\n');

  return { subject: `Your stocks, ${label}`, html, text };
}

module.exports = { SITE, MAX_NEWS_STOCKS, addDays, lastWeek, weekLabel, weekMove, shortName, isAbout, pickHeadlines, byMove, buildEmail };
