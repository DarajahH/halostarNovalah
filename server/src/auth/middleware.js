import jwt from 'jsonwebtoken';
export const requireAuth = (secret) => (req, res, next) => {
  try {
    req.userId = Number(jwt.verify(req.cookies.token || '', secret, { algorithms: ['HS256'] }).sub);
    next();
  } catch {
    res.status(401).json({ error: 'Not authenticated' });
  }
};
