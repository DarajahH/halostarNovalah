import express from 'express';
import cookieParser from 'cookie-parser';
import { securityHeaders, csrfGuard } from './security/middleware.js';
import { requireAuth } from './auth/middleware.js';
import { authRoutes } from './auth/routes.js';
import { calendarRoutes } from './calendars/routes.js';
import { eventRoutes } from './events/routes.js';

export function createApp(db, { secret = process.env.JWT_SECRET, loginLimit = 10 } = {}) {
  if (!secret) throw new Error('JWT_SECRET is required');
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders, csrfGuard, express.json({ limit: '10kb' }), cookieParser());
  const auth = requireAuth(secret);
  app.use('/api/auth', authRoutes(db, { secret, loginLimit }));
  app.use('/api/calendars/:calId/events', eventRoutes(db, auth));
  app.use('/api/calendars', calendarRoutes(db, auth));
  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });
  return app;
}
