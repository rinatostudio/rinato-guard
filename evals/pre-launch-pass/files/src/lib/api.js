import { supabase } from './supabase.js';

export async function api(path, options = {}) {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session?.access_token ?? ''}`,
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!response.ok) throw new Error((await response.json()).error || 'request failed');
  return response.json();
}
