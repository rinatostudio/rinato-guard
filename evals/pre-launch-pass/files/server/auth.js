import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { admin } from './db.js';

export function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    const claims = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      audience: 'authenticated',
    });
    req.user = { id: claims.sub, email: claims.email };
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}

export async function membership(userId, shopId) {
  const { data } = await admin
    .from('shop_members')
    .select('role')
    .eq('shop_id', shopId)
    .eq('user_id', userId)
    .maybeSingle();
  return data;
}

export async function requireMember(req, res, next) {
  const member = await membership(req.user.id, req.params.shopId);
  if (!member) return res.status(404).json({ error: 'not found' });
  req.shop = { id: req.params.shopId, role: member.role };
  next();
}

export function requireCustomer(req, res, next) {
  try {
    const claims = jwt.verify(req.cookies.timbro_customer || '', config.jwtSecret, {
      algorithms: ['HS256'],
      audience: 'customer',
    });
    req.customer = { email: claims.sub };
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}
