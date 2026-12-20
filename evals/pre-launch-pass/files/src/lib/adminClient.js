import { createClient } from '@supabase/supabase-js';

// Used by the Timbro team's admin screen to see every shop.
export const adminClient = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
