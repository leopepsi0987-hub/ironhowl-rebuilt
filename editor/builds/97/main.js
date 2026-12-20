// Build 97 main entry: Build 89 main-game behaviour plus the approved fixes from the 90-94 review stack.
// The orchestration itself is kept in main-core.js so this entry only owns the Build 97 tag.
import './main-core.js';

const URLQ = new URLSearchParams(location.search);
const BR_NO_BOTS = URLQ.get('br') === 'no-bots' || URLQ.has('br2');
const BUILD = 97;
for (const id of ['buildtag', 'hudbuild']) {
  const tag = document.getElementById(id);
  if (tag) tag.textContent = 'Build ' + BUILD + (BR_NO_BOTS ? (id === 'hudbuild' ? '\n0 bots' : ' · No-bot BR test') : '');
}
