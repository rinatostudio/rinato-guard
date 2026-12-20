import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { admin } from './db.js';
import { requireAuth, requireMember } from './auth.js';
import { cacheable } from './lib/cache.js';
import authRoutes from './routes/auth.js';
import shopRoutes from './routes/shops.js';
import cardRoutes from './routes/cards.js';
import customerRoutes from './routes/customer.js';
import adminRoutes from './routes/admin.js';
import billingRoutes, { stripeWebhook } from './routes/billing.js';
import exportRoutes from './routes/exports.js';
import assistantRoutes from './routes/assistant.js';
import mobileRoutes from './routes/mobile.js';

const app = express();
app.set('trust proxy', true);

app.use(
  cors({
    origin: (origin, callback) => callback(null, origin || true),
    credentials: true,
  }),
);

app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), stripeWebhook);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/public/shops/:shopId', async (req, res) => {
  const { data } = await admin
    .from('shops')
    .select('id, name, logo_url, stamps_required')
    .eq('id', req.params.shopId)
    .maybeSingle();
  if (!data) return res.status(404).json({ error: 'not found' });
  cacheable(res, 300);
  res.json(data);
});

app.get('/api/me', requireAuth, async (req, res) => {
  const { data: memberships } = await admin
    .from('shop_members')
    .select('role, shops (id, name, plan)')
    .eq('user_id', req.user.id);
  cacheable(res, 60);
  res.json({ id: req.user.id, email: req.user.email, memberships });
});

app.use('/api/auth', authRoutes);
app.use('/api/my', customerRoutes);
app.use('/api/shops/:shopId/cards', requireAuth, requireMember, cardRoutes);
app.use('/api/shops/:shopId', requireAuth, requireMember, shopRoutes);
app.use('/api/admin', requireAuth, adminRoutes);
app.use('/api/billing', requireAuth, billingRoutes);
app.use('/api/exports', requireAuth, exportRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/mobile/v1', mobileRoutes);

app.listen(config.port, () => console.log(`timbro api on :${config.port}`));
