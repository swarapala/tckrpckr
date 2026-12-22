// Saved answers from the data providers, so many visitors looking at the same stock cost one lookup.
const { getCache } = require('@vercel/functions');

const cache = new Map();
const loading = new Map();

// Vercel runs several copies of this server. Entries marked `shared` are also kept in Vercel's Runtime
// Cache, which all copies read. It has a monthly allowance, so it's only used for answers kept for
// several minutes or more. Without it (or outside Vercel) everything still works from memory.
async function readShared(key) {
  try {
    return (await getCache({ namespace: 'strikewiz' }).get(key)) || null;
  } catch (error) {
    console.error('Shared cache read:', error.message);
    return null;
  }
}

async function writeShared(key, entry, keepMs) {
  try {
    await getCache({ namespace: 'strikewiz' }).set(key, entry, { ttl: Math.ceil(keepMs / 1000) });
  } catch (error) {
    console.error('Shared cache write:', error.message);
  }
}

const isFresh = (entry) => !!entry && entry.expires > Date.now();
const isUsable = (entry) => !!entry && entry.expires + (entry.staleMs || 0) > Date.now();

function save(key, value, ttlMs, staleMs = 0) {
  const entry = { value, expires: Date.now() + ttlMs, staleMs };
  cache.set(key, entry);
  return entry;
}

/** The saved answer for this key, from memory or from the other copies of the server. */
async function findSaved(key, shared) {
  const mine = cache.get(key);
  if (isFresh(mine) || !shared) return mine;
  const theirs = await readShared(key);
  if (!isUsable(theirs) || (mine && mine.expires >= theirs.expires)) return mine;
  cache.set(key, theirs);
  return theirs;
}

/**
 * Returns the saved answer for `key`, or runs `fn` and saves its answer for `ttlMs`. Requests that arrive
 * while it runs wait for the same answer. If `fn` fails, an answer up to `staleMs` past its time is used.
 */
function cached(key, ttlMs, fn, { shared = false, staleMs = 0 } = {}) {
  const hit = cache.get(key);
  if (isFresh(hit)) return Promise.resolve(hit.value);
  if (loading.has(key)) return loading.get(key);

  const load = (async () => {
    const saved = await findSaved(key, shared);
    if (isFresh(saved)) return saved.value;
    try {
      const value = await fn();
      const entry = save(key, value, ttlMs, staleMs);
      if (shared) await writeShared(key, entry, ttlMs + staleMs);
      return value;
    } catch (error) {
      if (!isUsable(saved)) throw error;
      console.error(`Using an older answer for ${key}:`, error.message);
      return saved.value;
    }
  })().finally(() => loading.delete(key));
  loading.set(key, load);
  return load;
}

/**
 * Like `cached`, for many symbols at once, each saved separately: two portfolios that both hold AAPL share
 * its answer. `fetchMany` gets the symbols not saved yet and returns a Map. Symbols without data are left out.
 */
async function cachedEach(prefix, symbols, ttlMs, fetchMany, { staleMs = 0 } = {}) {
  const keyOf = (symbol) => `${prefix}:${symbol}`;
  const result = new Map();
  const missing = [];
  const waiting = [];
  for (const symbol of symbols) {
    const hit = cache.get(keyOf(symbol));
    if (isFresh(hit)) result.set(symbol, hit.value);
    else if (loading.has(keyOf(symbol))) waiting.push(symbol);
    else missing.push(symbol);
  }

  if (missing.length) {
    const batch = fetchMany(missing).then((found) => {
      for (const symbol of missing) save(keyOf(symbol), found.get(symbol) ?? null, ttlMs, staleMs);
    });
    for (const symbol of missing) loading.set(keyOf(symbol), batch);
    batch
      .catch(() => {}) // handled below, by everyone waiting for it
      .finally(() => missing.forEach((symbol) => loading.delete(keyOf(symbol))));
  }

  const wanted = [...missing, ...waiting];
  const outcomes = await Promise.allSettled(wanted.map((symbol) => loading.get(keyOf(symbol))));
  wanted.forEach((symbol, i) => {
    const entry = cache.get(keyOf(symbol));
    if (outcomes[i].status === 'rejected' && !isUsable(entry)) throw outcomes[i].reason;
    result.set(symbol, entry ? entry.value : null);
  });
  for (const [symbol, value] of result) if (value == null) result.delete(symbol);
  return result;
}

// Take out entries that can no longer be used
setInterval(() => {
  for (const [key, entry] of cache) if (!isUsable(entry)) cache.delete(key);
}, 10 * 60 * 1000).unref();

const forget = (key) => cache.delete(key);

module.exports = { cached, cachedEach, findSaved, isFresh, forget };
