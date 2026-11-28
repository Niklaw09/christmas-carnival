// Local business spotlights, one slot per game. Everything here is OFF until the business approves.
// To feature a business: fill in the fields for that game and set enabled: true.
// Nothing else in the game needs to change; the signs, banner and link all read from here.
export const SPONSORS = {
  race: {
    enabled: false,
    name: '',            // marquee top line, e.g. the business name
    tagline: '',         // marquee second line, e.g. 'Family Fun Park'
    building: '',        // sign on the building at the top right
    headline: '',        // big wooden sign, e.g. 'Arcade Open All Winter!'
    subline: '',         // ribbon under it, e.g. 'Gift Certificates Available!'
    card: '',            // gift-card style tag at the bottom right
    url: '',             // their website (opens in a new tab)
  },
  chimney: {
    enabled: false,
    name: '',            // shows as "Chimney swept by ___" while the sweep works, and on the results button
    url: '',
  },
};
// what the signs say while no business is featured
export const DEFAULTS = {
  race: {
    name: 'THE NORTH POLE', tagline: 'MINIATURE SPEEDWAY',
    building: 'PIT STOP · HOT COCOA',
    headline: 'HOLD TO GO!',
    subline: 'Too fast in a corner and you’ll spin out!',
    card: 'Merry Christmas!',
  },
  chimney: { name: '' },
};
export function sponsorFor(id) {
  const s = SPONSORS[id], d = DEFAULTS[id] || {};
  if (!s || !s.enabled) return { ...d, url: '', active: false };
  const pick = (k) => (s[k] && String(s[k]).trim()) || d[k] || '';
  return { name: pick('name'), tagline: pick('tagline'), building: pick('building'), headline: pick('headline'), subline: pick('subline'), card: pick('card'), url: s.url || '', active: true };
}
