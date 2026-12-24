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

// A small shield for the HUD, drawn once per tier as a data URL.
const iconCache = {};
export function rankIcon(tier) {
  const t = rankTier(tier) || 'bronze';
  if (iconCache[t]) return iconCache[t];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const col = RANK_COLORS[t];
  const i = RANK_TIERS.indexOf(t);
  // shield body
  const shield = () => {
    g.beginPath();
    g.moveTo(32, 3); g.lineTo(56, 11); g.lineTo(56, 33);
    g.quadraticCurveTo(56, 51, 32, 61);
    g.quadraticCurveTo(8, 51, 8, 33); g.lineTo(8, 11); g.closePath();
  };
  const grad = g.createLinearGradient(4, 4, 60, 60);
  grad.addColorStop(0, col); grad.addColorStop(1, 'rgba(10,12,16,0.92)');
  shield(); g.fillStyle = '#101318'; g.fill();
  shield(); g.lineWidth = 5; g.strokeStyle = col; g.stroke();
  // inner chevrons: 1, 2 or 3 by tier
  const chevrons = i < 3 ? 1 : i < 5 ? 2 : 3;
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 4; g.lineJoin = 'round'; g.lineCap = 'round';
  for (let k = 0; k < chevrons; k++) {
    const y = 24 + k * 9;
    g.beginPath(); g.moveTo(20, y + 6); g.lineTo(32, y); g.lineTo(44, y + 6); g.stroke();
  }
  // star pip for the top tiers
  if (i >= 5) { g.fillStyle = col; g.beginPath(); g.arc(32, 13, 4, 0, Math.PI * 2); g.fill(); }
  const url = c.toDataURL('image/png');
  iconCache[t] = url;
  return url;
}
