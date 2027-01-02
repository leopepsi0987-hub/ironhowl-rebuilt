// Ironhowl — rank tiers, the player's per-mode ranks and the badge resolver.
//
// Ranks are per mode (Fares, 24 Dec): the 4v4 / BR track has its own rank,
// Last Howl has its own, and 2v2 shows the player's HIGHEST rank. The lobby
// podium badge and the HUD badge by the player's name both come from
// resolveRank() for the mode the player has selected.
//
// Change the player's badges in RANKS. Test overrides:
//   ?rank=<tier>                  force a badge (bronze silver gold diamond royal crimson celestial legend)
//   ?mode=last_howl | 4v4 | 2v2   pick the mode at boot

export const RANK_TIERS = ['bronze', 'silver', 'gold', 'diamond', 'royal', 'crimson', 'celestial', 'legend'];

// The player's ranks, keyed by rank track.
export const RANKS = {
  br: 'gold',          // 4v4 (Clash Squad) / BR track
  lastHowl: 'crimson', // Last Howl
};

export const RANK_MODELS = {
  bronze:    'models/ranks/rank1_bronze.glb',
  silver:    'models/ranks/rank2_silver.glb',
  gold:      'models/ranks/rank3_gold.glb',
  diamond:   'models/ranks/rank4_diamond.glb',
  royal:     'models/ranks/rank5_royal.glb',
  crimson:   'models/ranks/rank6_crimson.glb',
  celestial: 'models/ranks/rank7_celestial.glb',
  legend:    'models/ranks/rank8_legend.glb',
};

export const RANK_COLORS = {
  bronze: '#c07a45', silver: '#cdd3da', gold: '#f2b32b', diamond: '#78e6f7',
  royal: '#8a6bff', crimson: '#e8456b', celestial: '#ffd0f2', legend: '#ff5f3d',
};

function query() {
  try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); }
}

export function rankTier(value) {
  const t = String(value || '').toLowerCase().trim();
  return RANK_TIERS.includes(t) ? t : null;
}

export function rankLabel(tier) {
  return (rankTier(tier) || 'bronze').toUpperCase();
}

// 2v2 shows the top rank among the player's ranks.
export function topRank(ranks = RANKS) {
  let best = null;
  for (const value of Object.values(ranks || {})) {
    const t = rankTier(value);
    if (t && (best === null || RANK_TIERS.indexOf(t) > RANK_TIERS.indexOf(best))) best = t;
  }
  return best || 'bronze';
}

export function rankKeyForMode(modeId) {
  const id = String(modeId || '');
  if (id.startsWith('last-howl')) return 'lastHowl'; // Last Howl, every squad size
  if (id === 'lone-wolf-2') return 'top';            // 2v2 shows the highest rank
  return 'br';                                       // 4v4 (clash-squad-4) and the other arena modes
}

// The badge for the mode the player has selected. ?rank= overrides it for tests.
export function resolveRank(modeId, override) {
  const forced = rankTier(override !== undefined ? override : query().get('rank'));
  if (forced) return forced;
  const key = rankKeyForMode(modeId);
  if (key === 'top') return topRank();
  return rankTier(RANKS[key]) || 'bronze';
}

// The HUD badge uses Fares's own badge picture for the tier (not a drawn shield).
export const RANK_ICONS = {
  bronze:    'assets/ranks/icons/bronze.png',
  silver:    'assets/ranks/icons/silver.png',
  gold:      'assets/ranks/icons/gold.png',
  diamond:   'assets/ranks/icons/diamond.png',
  royal:     'assets/ranks/icons/royal.png',
  crimson:   'assets/ranks/icons/crimson.png',
  celestial: 'assets/ranks/icons/celestial.png',
  legend:    'assets/ranks/icons/legend.png',
};

export function rankIcon(tier) {
  const t = rankTier(tier) || 'bronze';
  return RANK_ICONS[t];
}
