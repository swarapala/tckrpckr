// The weekly email: a preview for the signed-in user, the scheduled sending, and the unsubscribe link.
// Vercel calls /api/weekly-email/send on the schedule in vercel.json. Setup: supabase/weekly-email.sql.
const crypto = require('crypto');
const express = require('express');
const { SITE, MAX_NEWS_STOCKS, lastWeek, weekMove, pickHeadlines, byMove, buildEmail } = require('./digest');

const FROM = process.env.EMAIL_FROM || 'strikewiz <weekly@strikewiz.com>';
// Resend's free plan sends 100 emails a day, and sign-up emails may share it. Saturday's run leaves the
// rest for Sunday's.
const MAX_PER_RUN = 90;
const STOP_STARTING_AFTER = 80 * 1000; // Vercel ends the run at 120 seconds
const NEWS_SPACING = 1100; // Finnhub's free plan allows 60 lookups a minute

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function sameSecret(given, expected) {
  const hash = (text) => crypto.createHash('sha256').update(String(text)).digest();
  return crypto.timingSafeEqual(hash(given), hash(expected));
}

const sendingReady = () => !!process.env.RESEND_API_KEY;

/** Sends through Resend. The same `once` value within a day never sends a second copy. */
async function sendEmail({ to, email, stopUrl, once }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      ...(once ? { 'Idempotency-Key': once } : {}),
    },
    body: JSON.stringify({
      from: FROM,
      to,
      ...email,
      // Lets Gmail and others show their own unsubscribe button
      ...(stopUrl
        ? { headers: { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }
        : {}),
    }),
    signal: AbortSignal.timeout(15 * 1000),
  });
  if (!response.ok) throw new Error(`Resend ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** A small page for the unsubscribe link, which opens without signing in. */
const page = (title, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title} · strikewiz</title></head>
<body style="margin:0;color:#1b211e;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:19px;line-height:1.5;">
<div style="background:#0f3328;border-bottom:2px solid #be9a54;padding:24px;text-align:center;"><a href="${SITE}" style="font-family:Georgia,serif;font-size:30px;color:#f0eee4;text-decoration:none;">strikewiz</a></div>
<main style="max-width:560px;margin:0 auto;padding:40px 20px;"><h1 style="font-family:Georgia,serif;font-weight:400;font-size:28px;margin:0 0 16px;">${title}</h1>${body}</main>
</body></html>`;

/**
 * `data` has the lookups shared with the rest of the server: getWeekBars(symbols, week), getWeekNews(symbol, week),
 * getAssetInfo(symbol) and marketDate().
 */
function digestRoutes({ supabaseUrl, supabaseKey, requireUser, rateLimit, parseTicker, data }) {
  const router = express.Router();

  async function database(path, { token = supabaseKey, body } = {}) {
    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { apikey: supabaseKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15 * 1000),
    });
    if (!response.ok) throw new Error(`Supabase ${response.status} on ${path.split('?')[0]}`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  async function namesOf(symbols) {
    const names = new Map();
    for (let i = 0; i < symbols.length; i += 10) {
      const batch = symbols.slice(i, i + 10);
      const settled = await Promise.allSettled(batch.map((s) => data.getAssetInfo(s)));
      settled.forEach((outcome, j) => {
        names.set(batch[j], outcome.value?.name || '');
        if (outcome.status === 'rejected') console.error(`Weekly email name ${batch[j]}:`, outcome.reason?.message);
      });
    }
    return names;
  }

  /** Everything the email needs that doesn't depend on who it's for. */
  async function loadMarket(symbols, week) {
    const [bars, names] = await Promise.all([data.getWeekBars([...new Set([...symbols, 'SPY'])], week), namesOf(symbols)]);
    const move = (symbol) => weekMove(bars.get(symbol) || [], week);
    return {
      market: move('SPY'),
      stocks: new Map(symbols.map((symbol) => [symbol, { symbol, name: names.get(symbol), move: move(symbol) }])),
    };
  }

  /** The person's stocks, with headlines for the ones that moved most. `spacing` slows down the news lookups. */
  async function stocksFor(symbols, { stocks }, week, newsSeen, spacing) {
    const mine = symbols.map((s) => stocks.get(s)).filter(Boolean).sort(byMove);
    for (const stock of mine.slice(0, MAX_NEWS_STOCKS)) {
      if (!newsSeen.has(stock.symbol)) {
        if (spacing && newsSeen.size) await wait(spacing);
        const articles = await data.getWeekNews(stock.symbol, week).catch((error) => {
          console.error(`Weekly email news ${stock.symbol}:`, error.message);
          return [];
        });
        newsSeen.set(stock.symbol, pickHeadlines(articles, stock.symbol, stock.name));
      }
    }
    return mine.map((stock) => ({ ...stock, headlines: newsSeen.get(stock.symbol) || [] }));
  }

  const cleanTickers = (raw) => [...new Set(raw.map(parseTicker).filter(Boolean))];

  /** Last week's email for the signed-in user, or null if they have no stocks. */
  async function emailForUser(user) {
    const { id, token } = user;
    const portfolios = await database(`portfolios?select=id&user_id=eq.${id}`, { token });
    if (!portfolios.length) return null;
    const positions = await database(
      `positions?select=ticker&portfolio_id=in.(${portfolios.map((p) => p.id).join(',')})`,
      { token }
    );
    const symbols = cleanTickers(positions.map((p) => p.ticker));
    if (!symbols.length) return null;
    const week = lastWeek(data.marketDate());
    const market = await loadMarket(symbols, week);
    const stocks = await stocksFor(symbols, market, week, new Map());
    return buildEmail({ week, stocks, market: market.market });
  }

  const NO_STOCKS = 'Add at least one stock to your portfolio first. The email is about the stocks you hold.';

  // The signed-in user's own email, to look at in Settings
  router.get('/preview', requireUser, rateLimit({ name: 'digest', limit: 20, windowMs: 60 * 60 * 1000, message: 'Please try again in an hour.' }), async (req, res) => {
    try {
      const email = await emailForUser(req.user);
      if (!email) return res.status(404).json({ error: NO_STOCKS });
      res.json({ subject: email.subject, html: email.html });
    } catch (error) {
      console.error('Weekly email preview:', error.message);
      res.status(502).json({ error: "The email couldn't be put together just now. Please try again shortly." });
    }
  });

  // Sends it to the signed-in user's own address right away, to check that it arrives
  router.post('/test', requireUser, rateLimit({ name: 'digest-test', limit: 3, windowMs: 24 * 60 * 60 * 1000, message: 'You can send yourself 3 copies a day. Please try again tomorrow.' }), async (req, res) => {
    if (!sendingReady()) return res.status(503).json({ error: "Sending email isn't set up on this site yet." });
    try {
      const email = await emailForUser(req.user);
      if (!email) return res.status(404).json({ error: NO_STOCKS });
      await sendEmail({ to: req.user.email, email });
      res.json({ sentTo: req.user.email });
    } catch (error) {
      console.error('Weekly email test:', error.message);
      res.status(502).json({ error: "The email couldn't be sent just now. Please try again shortly." });
    }
  });

  // Whether the setup is complete, without showing any key. `database` also proves that CRON_SECRET is the
  // key from supabase/weekly-email.sql, because the database refuses any other.
  let checked = { at: 0, database: false };
  router.get('/status', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (secret && Date.now() - checked.at > 60 * 1000) {
      checked = { at: Date.now(), database: false };
      try {
        await database('rpc/weekly_email_due', { body: { p_key: secret, p_week: lastWeek(data.marketDate()).friday } });
        checked.database = true;
      } catch (error) {
        console.error('Weekly email setup check:', error.message);
      }
    }
    res.json({ resendKey: sendingReady(), scheduleKey: !!secret, database: checked.database });
  });

  // Vercel calls this on Saturday, and again on Sunday for anyone Saturday's run didn't reach
  router.get('/send', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    const given = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!secret || !sameSecret(given, secret)) return res.status(401).json({ error: 'Not allowed' });
    if (!sendingReady()) return res.status(503).json({ error: 'RESEND_API_KEY is not set' });

    const started = Date.now();
    const week = lastWeek(data.marketDate());
    let sent = 0;
    let failed = 0;
    try {
      const due = (await database('rpc/weekly_email_due', { body: { p_key: secret, p_week: week.friday } }))
        .map((person) => ({ ...person, symbols: cleanTickers(person.tickers) }))
        .filter((person) => person.symbols.length)
        .slice(0, MAX_PER_RUN);
      if (due.length) {
        const market = await loadMarket(cleanTickers(due.flatMap((p) => p.symbols)), week);
        // Without any prices the email has nothing to say, so the next run tries again
        if (![...market.stocks.values()].some((s) => s.move)) throw new Error('No prices for the week');
        const newsSeen = new Map();

        for (const person of due) {
          if (Date.now() - started > STOP_STARTING_AFTER) break;
          const stopUrl = `${SITE}/api/weekly-email/stop?code=${person.stop_code}`;
          const stocks = await stocksFor(person.symbols, market, week, newsSeen, NEWS_SPACING);
          const email = buildEmail({ week, stocks, market: market.market, stopUrl });
          const claim = { p_key: secret, p_user: person.user_id, p_week: week.friday };
          try {
            if (!(await database('rpc/claim_weekly_email', { body: claim }))) continue;
            try {
              await sendEmail({ to: person.email, email, stopUrl, once: `weekly-${person.user_id}-${week.friday}` });
              sent += 1;
            } catch (error) {
              await database('rpc/claim_weekly_email', { body: { ...claim, p_undo: true } });
              throw error;
            }
          } catch (error) {
            failed += 1;
            console.error('Weekly email not sent:', error.message);
          }
          await wait(250); // Resend limits emails per second
        }
      }
      console.log(`Weekly email for ${week.friday}: ${due.length} due, ${sent} sent, ${failed} failed`);
      res.status(failed ? 500 : 200).json({ week: week.friday, due: due.length, sent, failed });
    } catch (error) {
      console.error('Weekly email run:', error.message);
      res.status(500).json({ error: 'The weekly email run failed', sent });
    }
  });

  // Opening the link only shows a button, because some mail programs open every link to check it
  router.get('/stop', (req, res) => {
    if (!UUID.test(req.query.code || '')) {
      return res.status(400).send(page('This link is incomplete', `<p>You can turn the weekly email off in Settings on <a href="${SITE}">strikewiz.com</a>.</p>`));
    }
    res.send(
      page(
        'Stop the weekly email?',
        `<p>You won't get the weekly email about your stocks anymore. Your account and portfolio stay as they are.</p>
<form method="post" action="/api/weekly-email/stop?code=${req.query.code}"><button style="font:inherit;padding:12px 22px;background:#10382b;color:#fff;border:0;cursor:pointer;">Stop the weekly email</button></form>`
      )
    );
  });

  // Also called directly by Gmail and others when their own unsubscribe button is used
  router.post('/stop', async (req, res) => {
    try {
      if (!UUID.test(req.query.code || '')) throw new Error('Bad code');
      await database('rpc/stop_weekly_email', { body: { p_code: req.query.code } });
      res.send(page('The weekly email is off', `<p>You can turn it on again at any time in Settings on <a href="${SITE}">strikewiz.com</a>.</p>`));
    } catch (error) {
      console.error('Weekly email stop:', error.message);
      res.status(502).send(page("That didn't work", `<p>The weekly email is still on. Please try again, or turn it off in Settings on <a href="${SITE}">strikewiz.com</a>.</p>`));
    }
  });

  return router;
}

module.exports = digestRoutes;
