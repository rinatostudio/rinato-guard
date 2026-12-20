import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

export const admin = createClient(config.supabaseUrl, config.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
