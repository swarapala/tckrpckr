// Vercel serverless function: every /api/* request is rewritten here (see vercel.json)
// and handled by the same Express app used for local development.
module.exports = require('../server/app');
