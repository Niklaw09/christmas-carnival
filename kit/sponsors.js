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
  junk: {
    enabled: false,
    name: '',            // on the truck's side panel, the crew uniforms and the banner, e.g. 'Acme Junk Removal'
    tagline: '',         // the banner line (defaults to "Santa brings the gifts. We haul the junk!")
    banner: '',          // small line under the name on the truck, e.g. a phone number
    logo: '',            // optional logo image (path or full URL); square-ish works best. Text is used when empty.
    color: '',           // optional brand colour for the panels, e.g. '#1b6b3a'
    url: '',             // their website: the banner and results button link here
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
  junk: { name: 'JOLLY HAULERS', tagline: 'Santa brings the gifts. We haul the junk!', banner: 'JUNK REMOVAL', logo: '', color: '#c8102e' },
};
export function sponsorFor(id) {
  const s = SPONSORS[id], d = DEFAULTS[id] || {};
  if (!s || !s.enabled) return { ...d, url: '', active: false };
  const pick = (k) => (s[k] && String(s[k]).trim()) || d[k] || '';
  return { name: pick('name'), tagline: pick('tagline'), building: pick('building'), headline: pick('headline'), subline: pick('subline'), card: pick('card'), banner: pick('banner'), logo: pick('logo'), color: pick('color'), url: s.url || '', active: true };
}
