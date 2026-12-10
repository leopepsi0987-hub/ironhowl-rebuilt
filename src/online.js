// Supabase (free tier) connection. Publishable key is safe in the browser; tables must use RLS.
export const SUPABASE_URL = 'https://xzieitabhumrsifpnwlj.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_R-PqsUfpWzBkpvywn-i30g_ZluG0s01';

const HEADERS = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY };

export async function ping() {
  try { const r = await fetch(SUPABASE_URL + '/rest/v1/', { headers: { apikey: SUPABASE_KEY } }); return r.status; } catch (e) { return 0; }
}

// leaderboard: public read, public insert (RLS policies on the table allow both)
export async function submitScore(name, mode, score) {
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/leaderboard', {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ name: String(name).slice(0, 24), mode, score: Math.max(0, score | 0) }),
    });
    return r.ok;
  } catch (e) { return false; }
}

export async function fetchTop(mode, limit = 20) {
  try {
    let u = SUPABASE_URL + '/rest/v1/leaderboard?select=name,mode,score&order=score.desc&limit=' + limit;
    if (mode) u += '&mode=eq.' + encodeURIComponent(mode);
    const r = await fetch(u, { headers: HEADERS });
    if (!r.ok) return [];
    return await r.json();
  } catch (e) { return []; }
}
