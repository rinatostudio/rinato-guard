import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { membership } from '../auth.js';

// Monthly customer exports are written by a nightly job to EXPORT_DIR/<shopId>/<yyyy-mm>.csv
const router = Router();

router.get('/download', async (req, res) => {
  const shopId = String(req.query.shop || '');
  const file = String(req.query.file || '');
  if (!/^[0-9a-f-]{36}$/i.test(shopId)) return res.status(400).json({ error: 'bad shop' });

  const member = await membership(req.user.id, shopId);
  if (!member) return res.status(404).json({ error: 'not found' });

  const filePath = path.join(config.exportDir, shopId, file);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'not found' });

  res.type('text/csv');
  fs.createReadStream(filePath).pipe(res);
});

export default router;
