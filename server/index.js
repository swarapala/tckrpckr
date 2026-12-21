// Local development server. In production the same app runs as a Vercel function (api/index.js).
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
require('dotenv').config();

const app = require('./app');

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`API available at http://localhost:${PORT}/api`);
});
