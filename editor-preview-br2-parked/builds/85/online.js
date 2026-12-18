// Personal scores for the offline release. No network requests or shared board.
const KEY = 'ironhowl.offline.build85.scores';
const modes = new Set(['lasthowl', 'lonewolf', 'duel']);
function load() {
  try {
    const rows = JSON.parse(window.IronhowlPreviewSave.getItem(KEY) || '[]');
    return Array.isArray(rows) ? rows.filter(r => r && modes.has(r.mode) &&
      typeof r.name === 'string' && Number.isSafeInteger(r.score) && r.score >= 0) : [];
  } catch { return []; }
}
export async function submitScore(name, mode, score) {
  if (!modes.has(mode) || !Number.isSafeInteger(score) || score < 0) return false;
  const rows = load();
  rows.push({ name: String(name || 'HOWL').slice(0, 24), mode, score });
  rows.sort((a, b) => b.score - a.score);
  try { window.IronhowlPreviewSave.setItem(KEY, JSON.stringify(rows.slice(0, 100))); return true; }
  catch { return false; }
}
export async function fetchTop(mode, limit = 20) {
  return load().filter(r => !mode || r.mode === mode).sort((a, b) => b.score - a.score)
    .slice(0, Math.min(100, Math.max(0, limit)));
}
