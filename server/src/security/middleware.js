export function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });
  next();
}

// CSRF defence: state-changing requests need a custom header (which cross-site forms can't send) and JSON.
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'halostar') return res.status(403).json({ error: 'Missing CSRF header' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'JSON required' });
  next();
}

export function rateLimit({ max, windowMs }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const recent = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    hits.set(req.ip, [...recent, now]);
    next();
  };
}
