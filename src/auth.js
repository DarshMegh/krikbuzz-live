import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from './db.js';

const reply = u => ({ token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u.id, email: u.email, name: u.name, role: u.role } });
export const auth = Router();

auth.post('/signup', async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (![email, password, name].every(v => typeof v === 'string' && v.trim()) || password.length < 6)
    return res.status(400).json({ error: 'email, name and a 6+ char password required' });
  try {
    const { rows } = await db.query('INSERT INTO users(email,hash,name) VALUES($1,$2,$3) RETURNING *',
      [email.toLowerCase(), await bcrypt.hash(password, 10), name]);
    res.status(201).json(reply(rows[0]));
  } catch (e) {
    res.status(e.code === '23505' ? 409 : 500).json({ error: 'signup failed' });
  }
});

auth.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};
    const { rows: [u] } = await db.query('SELECT * FROM users WHERE email=$1', [String(email).toLowerCase()]);
    if (!u || !await bcrypt.compare(String(password), u.hash)) return res.status(401).json({ error: 'wrong credentials' });
    res.json(reply(u));
  } catch (e) { next(e); }
});

export const requireRole = (...roles) => (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization ?? '').slice(7), process.env.JWT_SECRET); }
  catch { return res.status(401).json({ error: 'login required' }); }
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'forbidden' });
  next();
};
