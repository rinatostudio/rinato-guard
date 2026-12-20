import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { admin } from '../db.js';
import { sendMail } from '../lib/mail.js';

const router = Router();

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

// Customers open their card with a code sent by email.
router.post('/customer/code', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await admin.from('login_codes').insert({
    email,
    code,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  await sendMail({ to: email, subject: 'Your Timbro code', text: `Your code is ${code}` });
  res.json({ ok: true });
});

router.post('/customer/verify', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const { data } = await admin
    .from('login_codes')
    .select('id')
    .eq('email', email)
    .eq('code', String(req.body.code))
    .gt('expires_at', new Date().toISOString())
    .limit(1);
  if (!data?.length) return res.status(401).json({ error: 'wrong code' });

  const session = jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: email,
    audience: 'customer',
    expiresIn: '30d',
  });
  res.cookie('timbro_customer', session, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.json({ ok: true });
});

// Staff password reset.
router.post('/staff/reset', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const { data: user } = await admin.rpc('user_id_by_email', { p_email: email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await admin.from('password_resets').insert({
      token_hash: sha256(token),
      user_id: user,
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
    const origin = `${req.protocol}://${req.get('x-forwarded-host') || req.get('host')}`;
    await sendMail({
      to: email,
      subject: 'Reset your Timbro password',
      text: `Choose a new password: ${origin}/reset?token=${token}`,
    });
  }
  res.json({ ok: true });
});

router.post('/staff/reset/confirm', async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 10) return res.status(400).json({ error: 'password too short' });

  const { data: reset } = await admin
    .from('password_resets')
    .update({ used_at: new Date().toISOString() })
    .eq('token_hash', sha256(String(req.body.token || '')))
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .select('user_id')
    .maybeSingle();
  if (!reset) return res.status(400).json({ error: 'invalid or expired link' });

  await admin.auth.admin.updateUserById(reset.user_id, { password });
  res.json({ ok: true });
});

export default router;
