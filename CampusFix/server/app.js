const path = require('node:path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const { requestStore } = require('./database');
const { options, clean, validateRequest, validFilters } = require('./rules');

function requireUser(req, res, next) {
  if (!req.session.user) return res.status(401).json({ message: 'Log in to continue.' });
  next();
}

function createApp(db, secret) {
  const app = express();
  const store = requestStore(db);
  const cookieName = 'campusfix.sid';
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use(express.static(path.join(__dirname, '../public')));
  app.get('/inter.woff2', (req, res) => res.sendFile(path.resolve(
    __dirname, '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'
  )));
  app.get('/icons.js', (req, res) => res.sendFile(path.resolve(
    __dirname, '../node_modules/lucide/dist/umd/lucide.min.js'
  )));

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method) && req.get('Sec-Fetch-Site') === 'cross-site') {
      return res.status(403).json({ message: 'Cross-site changes are not allowed.' });
    }
    next();
  });
  app.use(express.json({ limit: '24kb' }));
  app.use(session({
    secret, name: cookieName, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }
  }));

  app.get('/api/session', (req, res) => {
    res.json({ user: req.session.user ?? null, options });
  });

  app.post('/api/auth/login', async (req, res, next) => {
    const email = clean(req.body?.email);
    const password = req.body?.password;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: 'Enter a valid email and password.' });
    }
    const account = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!account || !(await bcrypt.compare(password, account.password_hash))) {
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }
    req.session.regenerate(error => {
      if (error) return next(error);
      const { id, name, role } = account;
      req.session.user = { id, name, role };
      res.json(req.session.user);
    });
  });

  app.post('/api/auth/logout', (req, res, next) => {
    req.session.destroy(error => {
      if (error) return next(error);
      res.clearCookie(cookieName).status(204).end();
    });
  });

  app.get('/api/requests', (req, res) => {
    if (!validFilters(req.query)) return res.status(400).json({ message: 'Invalid search or filter.' });
    if (req.query.mine && !req.session.user) return res.status(401).json({ message: 'Log in to view your requests.' });
    res.json(store.list(req.query, req.session.user?.id));
  });

  app.param('id', (req, res, next, id) => {
    req.requestId = /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) ? Number(id) : -1;
    next();
  });
  const missing = { message: 'Request not found.' };
  app.get('/api/requests/:id', (req, res) => {
    const result = store.details(req.requestId);
    if (!result) return res.status(404).json(missing);
    res.json(result);
  });

  app.post('/api/requests', requireUser, (req, res) => {
    const { data, errors } = validateRequest(req.body ?? {});
    if (Object.keys(errors).length) {
      return res.status(400).json({ message: 'Check the highlighted fields.', errors });
    }
    res.status(201).json(store.create(data, req.session.user.id));
  });

  app.patch('/api/requests/:id/status', requireUser, (req, res) => {
    const user = req.session.user;
    if (user.role !== 'staff') return res.status(403).json({ message: 'Facility staff only.' });
    const { status, note = '' } = req.body ?? {};
    if (!options.statuses.includes(status)) return res.status(400).json({ message: 'Invalid status.' });
    const result = store.advance(req.requestId, status, note, user.id);
    if (result.error === 404) return res.status(404).json(missing);
    if (result.error === 409) return res.status(409).json({ message: 'Only the next status is allowed. Reload to see the latest status.' });
    if (result.error === 400) return res.status(400).json({ message: result.message, errors: { note: result.message } });
    res.json(result);
  });

  app.delete('/api/requests/:id', requireUser, (req, res) => {
    const status = store.cancel(req.requestId, req.session.user.id);
    if (status === 204) return res.status(204).end();
    const messages = { 403: 'Only the reporter can cancel this request.', 404: missing.message, 409: 'Only open requests can be cancelled.' };
    res.status(status).json({ message: messages[status] });
  });

  app.use('/api', (req, res) => res.status(404).json({ message: 'Unknown route.' }));
  app.use((error, req, res, next) => {
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ message: 'Invalid request body.' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error. Please try again.' });
  });
  return app;
}

module.exports = { createApp };
