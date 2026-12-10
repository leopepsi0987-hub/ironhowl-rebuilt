// Supabase (free tier) connection. Publishable key is safe in the browser; tables must use RLS.
export const SUPABASE_URL = 'https://xzieitabhumrsifpnwlj.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_R-PqsUfpWzBkpvywn-i30g_ZluG0s01';
export async function ping() {
  try { const r = await fetch(SUPABASE_URL + '/rest/v1/', { headers: { apikey: SUPABASE_KEY } }); return r.status; } catch (e) { return 0; }
}
