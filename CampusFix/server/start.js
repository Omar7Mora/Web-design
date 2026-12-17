const { openDatabase } = require('./database');
const { createApp } = require('./app');

const secret = process.env.SESSION_SECRET;
if (!secret || secret.trim().length < 32) {
  throw new Error('Set SESSION_SECRET in .env to at least 32 random characters. See README.md.');
}
const db = openDatabase();
const port = Number(process.env.PORT || 3000);
createApp(db, secret).listen(port, '127.0.0.1', () => {
  console.log(`CampusFix running at http://127.0.0.1:${port}`);
});
